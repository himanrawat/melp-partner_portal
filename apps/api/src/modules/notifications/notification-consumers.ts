import { CommercialRuleApproved, DealDecided, DealSubmitted, type OutboxRegistry } from "@melp/contracts";
import { sql } from "drizzle-orm";
import type pg from "pg";
import type { z } from "zod";
import { inspectLogin, UnsafeDatabaseLoginError } from "../../platform/database/login-inspection.js";
import { PermanentConsumerError, type OutboxConsumer } from "../../platform/outbox/consumer-host.js";
import { ReceiptConsumer, type ConsumedEvent, type ConsumerTx } from "../../platform/outbox/receipt-consumer.js";

/*
 * The notifications module's outbox consumers (docs/PHASES.md B-4). Each
 * runs under melp_notify and turns one event into Action Center items:
 * the reminder that Melp owes a decision, the protection expiry, and a
 * notice when an approved rule changes the terms. Items carry codes and
 * parameters only; the portal words them.
 */

interface ActionItemRow {
  readonly organizationId: string;
  readonly type: string;
  readonly kind: "required" | "waiting" | "recommended";
  readonly owner: object;
  readonly params: object;
  readonly dueAt: string | null;
  readonly expiresAt: string | null;
  readonly subject: string;
  readonly sourceEventId: string;
}

/** Adds an item unless the same one is already open (a repeated or repaired event changes nothing). */
async function addItem(tx: ConsumerTx, item: ActionItemRow): Promise<void> {
  await tx.execute(sql`
    INSERT INTO action_item (organization_id, type, kind, owner, params, due_at, expires_at, subject, source_event_id)
    VALUES (${item.organizationId}, ${item.type}, ${item.kind}, ${JSON.stringify(item.owner)}::jsonb,
            ${JSON.stringify(item.params)}::jsonb, ${item.dueAt}::timestamptz, ${item.expiresAt}::timestamptz,
            ${item.subject}, ${item.sourceEventId})
    ON CONFLICT (organization_id, type, subject) WHERE resolved_at IS NULL DO NOTHING`);
}

function organizationOf(event: ConsumedEvent<unknown>): string {
  if (!event.organizationId) throw new PermanentConsumerError("MissingOrganization");
  return event.organizationId;
}

type Submitted = z.infer<typeof DealSubmitted.payload>;

/** A registration arrived: Melp owes a decision, due by the review target when one was set. */
export class DealSubmittedConsumer extends ReceiptConsumer<Submitted> {
  readonly name = "notifications.deal_submitted";

  constructor(pool: pg.Pool, registry: OutboxRegistry) {
    super(pool, registry);
  }

  protected async apply(tx: ConsumerTx, event: ConsumedEvent<Submitted>): Promise<void> {
    await addItem(tx, {
      organizationId: organizationOf(event),
      type: "deals.awaiting_decision",
      kind: "waiting",
      owner: { kind: "melp", name: null },
      params: { dealId: event.payload.dealId, customer: event.payload.customer },
      dueAt: event.payload.reviewDueAt,
      expiresAt: null,
      subject: event.payload.dealId,
      sourceEventId: event.id,
    });
  }
}

type Decided = z.infer<typeof DealDecided.payload>;

/** Melp decided: the waiting item closes; an accepted deal's protection expiry becomes the partner's item. */
export class DealDecidedConsumer extends ReceiptConsumer<Decided> {
  readonly name = "notifications.deal_decided";

  constructor(pool: pg.Pool, registry: OutboxRegistry) {
    super(pool, registry);
  }

  protected async apply(tx: ConsumerTx, event: ConsumedEvent<Decided>): Promise<void> {
    const organizationId = organizationOf(event);
    await tx.execute(sql`
      UPDATE action_item SET resolved_at = now()
       WHERE organization_id = ${organizationId} AND type = 'deals.awaiting_decision'
         AND subject = ${event.payload.dealId} AND resolved_at IS NULL`);
    const endsAt = event.payload.protectionEndsAt;
    if (event.payload.decision !== "accepted" || endsAt === null) return;
    await addItem(tx, {
      organizationId,
      type: "deals.protection_expiring",
      kind: "required",
      owner: { kind: "role", role: "partner_sales" },
      params: { dealId: event.payload.dealId, customer: event.payload.customer },
      dueAt: endsAt,
      // The item leaves the Action Center when protection ends; the deal then shows as expired.
      expiresAt: endsAt,
      subject: event.payload.dealId,
      sourceEventId: event.id,
    });
  }
}

type RuleApproved = z.infer<typeof CommercialRuleApproved.payload>;

/** An approved rule changes the terms: each approved partner it applies to gets a notice for its admin. */
export class RuleApprovedConsumer extends ReceiptConsumer<RuleApproved> {
  readonly name = "notifications.rule_approved";

  constructor(pool: pg.Pool, registry: OutboxRegistry) {
    super(pool, registry);
  }

  protected async apply(tx: ConsumerTx, event: ConsumedEvent<RuleApproved>): Promise<void> {
    const { kind, scopeLevel, scopeKey, ruleVersionId, effectiveFrom } = event.payload;
    const partners = await tx.execute<{ organization_id: string }>(sql`
      SELECT organization_id FROM partner_application
       WHERE status = 'approved'
         AND (${scopeLevel} = 'program'
           OR (${scopeLevel} = 'track' AND track = ${scopeKey})
           OR (${scopeLevel} = 'partner' AND organization_id::text = ${scopeKey}))`);
    for (const { organization_id: organizationId } of partners.rows) {
      await addItem(tx, {
        organizationId,
        type: "deals.terms_changed",
        kind: "recommended",
        owner: { kind: "role", role: "partner_admin" },
        params: { ruleKind: kind, effectiveFrom },
        dueAt: null,
        expiresAt: null,
        subject: ruleVersionId,
        sourceEventId: event.id,
      });
    }
  }
}

/** Every notifications consumer, for the worker. */
export function notificationConsumers(pool: pg.Pool, registry: OutboxRegistry): OutboxConsumer[] {
  return [
    new DealSubmittedConsumer(pool, registry),
    new DealDecidedConsumer(pool, registry),
    new RuleApprovedConsumer(pool, registry),
  ];
}

/** Fail closed if the notifications consumers are given an owner, a bypass or the ledger's login. */
export async function assertNotifyLogin(pool: pg.Pool): Promise<void> {
  const requirement =
    "The notifications worker needs a non-owner, non-bypass login that writes Action Center items and cannot post to the ledger.";
  const facts = await inspectLogin(pool);
  if (
    facts.login !== facts.sessionLogin ||
    facts.superuser ||
    facts.bypassrls ||
    facts.ownedTables > 0 ||
    facts.unsafeMembership
  ) {
    throw new UnsafeDatabaseLoginError(facts.login, "has owner, bypass or inherited elevated rights", requirement);
  }
  const rights = await pool.query<{ can_notify: boolean; can_post: boolean }>(`
    SELECT has_table_privilege(current_user, 'public.action_item', 'INSERT') AS can_notify,
           has_table_privilege(current_user, 'public.journal_entry', 'INSERT')
        OR has_table_privilege(current_user, 'public.posting', 'INSERT') AS can_post`);
  if (!rights.rows[0]?.can_notify || rights.rows[0].can_post) {
    throw new UnsafeDatabaseLoginError(facts.login, "notification capabilities are incorrect", requirement);
  }
}
