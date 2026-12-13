import { z } from "zod";

/**
 * Outbox event contracts (ADR 0006). Each (topic, schemaVersion) has one
 * payload schema: identifiers and the minimum data its consumers need, never
 * sensitive fields (those stay in their source tables). Changing a payload's
 * shape means a new schemaVersion, so old events stay readable.
 */

/** Largest payload, in bytes of its JSON text. packages/db enforces the same limit. */
export const MAX_OUTBOX_PAYLOAD_BYTES = 8192;

/** "area.event", lower snake case, e.g. "deal.accepted" or "commercial_rule.approved". */
export const OUTBOX_TOPIC_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

export interface OutboxEventDefinition<S extends z.ZodType = z.ZodType> {
  readonly topic: string;
  readonly schemaVersion: number;
  readonly payload: S;
}

export class InvalidOutboxEventDefinitionError extends Error {
  constructor(reason: string) {
    super(`Invalid outbox event definition: ${reason}`);
    this.name = "InvalidOutboxEventDefinitionError";
  }
}

/** Declares an event. Throws at module load for a malformed definition. */
export function defineOutboxEvent<S extends z.ZodType>(definition: OutboxEventDefinition<S>): OutboxEventDefinition<S> {
  if (!OUTBOX_TOPIC_PATTERN.test(definition.topic)) {
    throw new InvalidOutboxEventDefinitionError(`topic "${definition.topic}" is not "area.event"`);
  }
  if (
    !Number.isInteger(definition.schemaVersion) ||
    definition.schemaVersion < 1 ||
    definition.schemaVersion > 32_767
  ) {
    throw new InvalidOutboxEventDefinitionError(`schemaVersion ${definition.schemaVersion} is not 1..32767`);
  }
  return Object.freeze({ ...definition });
}

/** The registry key for a definition: "topic@version". */
export const outboxEventKey = (definition: Pick<OutboxEventDefinition, "topic" | "schemaVersion">) =>
  `${definition.topic}@${definition.schemaVersion}`;

/** A registered event and the consumers that must handle it (each leaves a receipt). */
export interface OutboxRegistration {
  readonly event: OutboxEventDefinition;
  readonly consumers: readonly string[];
}

/** Registry keyed by "topic@version". */
export type OutboxRegistry = Readonly<Record<string, OutboxRegistration>>;

/**
 * Builds the registry the writer (producer) and the relay both consult.
 * Consumers before producers: a pair is registered, with its consumers, and
 * deployed to every relay replica before any producer emits it.
 */
export function defineOutboxRegistry(registrations: readonly OutboxRegistration[]): OutboxRegistry {
  const registry: Record<string, OutboxRegistration> = {};
  for (const registration of registrations) {
    const key = outboxEventKey(registration.event);
    if (Object.hasOwn(registry, key)) {
      throw new InvalidOutboxEventDefinitionError(`duplicate ${key}`);
    }
    if (
      registration.consumers.length === 0 ||
      new Set(registration.consumers).size !== registration.consumers.length ||
      registration.consumers.some((consumer) => !OUTBOX_TOPIC_PATTERN.test(consumer))
    ) {
      throw new InvalidOutboxEventDefinitionError(`invalid consumers for ${key}`);
    }
    registry[key] = Object.freeze({
      event: registration.event,
      consumers: Object.freeze([...registration.consumers]),
    });
  }
  return Object.freeze(registry);
}

/**
 * The production registry. Every pair has a worker consumer before a business
 * producer emits it.
 *
 * Rules (ADR 0006, amendment):
 * - Add every new pair to src/outbox-registry.lock.json in the same change.
 * - Never change a published pair's consumers or remove the pair while its
 *   events are retained: add a consumer by publishing a new schema version.
 *   CI compares the lock with the one on `main`.
 */
/** Request for one balanced, same-currency journal. Only a tenant-scoped business producer may emit it. */
export const LedgerJournalRequested = defineOutboxEvent({
  topic: "ledger.journal_requested",
  schemaVersion: 1,
  payload: z
    .object({
      debitAccountId: z.uuid(),
      creditAccountId: z.uuid(),
      currency: z.string().regex(/^[A-Z]{3}$/),
      amountMinor: z
        .string()
        .regex(/^[1-9][0-9]*$/)
        .refine((v) => BigInt(v) <= 9_223_372_036_854_775_807n),
    })
    .refine((v) => v.debitAccountId !== v.creditAccountId),
});

/** A partner registered a deal or referral: Melp's review is due (B-4). */
export const DealSubmitted = defineOutboxEvent({
  topic: "deals.submitted",
  schemaVersion: 1,
  payload: z.object({
    dealId: z.uuid(),
    kind: z.enum(["deal", "referral"]),
    customer: z.string().min(1).max(200),
    /** From the approved deal policy and calendar; null when none was approved. */
    reviewDueAt: z.iso.datetime({ offset: true }).nullable(),
  }),
});

/** Melp decided a registration. An accepted deal carries when its protection ends. */
export const DealDecided = defineOutboxEvent({
  topic: "deals.decided",
  schemaVersion: 1,
  payload: z.object({
    dealId: z.uuid(),
    kind: z.enum(["deal", "referral"]),
    customer: z.string().min(1).max(200),
    decision: z.enum(["accepted", "rejected", "conflict"]),
    protectionEndsAt: z.iso.datetime({ offset: true }).nullable(),
  }),
});

/** A commercial rule version was approved. Global for program and track rules; partner rules carry their organization. */
export const CommercialRuleApproved = defineOutboxEvent({
  topic: "commercial_rules.approved",
  schemaVersion: 1,
  payload: z.object({
    ruleVersionId: z.uuid(),
    kind: z.enum(["deal_policy", "business_calendar"]),
    scopeLevel: z.enum(["program", "track", "partner"]),
    scopeKey: z.string().min(1).max(100),
    effectiveFrom: z.iso.datetime({ offset: true }),
  }),
});

export const OUTBOX_REGISTRY = defineOutboxRegistry([
  { event: LedgerJournalRequested, consumers: ["ledger.post_journal"] },
  { event: DealSubmitted, consumers: ["notifications.deal_submitted"] },
  { event: DealDecided, consumers: ["notifications.deal_decided"] },
  { event: CommercialRuleApproved, consumers: ["notifications.rule_approved"] },
]);
