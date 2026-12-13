import { z } from "zod";
import { boundedText, characterCount } from "../text.js";

/*
 * DRAFT — Support (docs/PHASES.md, Module map row 11; built in B-11 with
 * `support_case`, a separate audited Melp support scope, and support notices
 * through `notifications`). The UI track (UI-11) builds against these shapes
 * with fixtures. Not part of the published OpenAPI document.
 *
 * Endpoints the portal expects (scoped to the active organization;
 * docs/PHASES.md API row "POST/GET /support-cases"):
 *   GET  /support-cases   → SupportCasesResponse
 *   POST /support-cases   SupportCaseCreate → SupportCase
 *
 * Own-organization roles apply. Melp support staff read and answer cases in
 * their own audited scope, never through the partner portal.
 */

const Timestamp = z.iso.datetime({ offset: true });
const HttpsUrl = z.url({ protocol: /^https$/ });

/** Times in the order given: oldest first ("asc") or newest first ("desc"). */
function ordered<T>(items: readonly T[], at: (item: T) => string, direction: "asc" | "desc"): boolean {
  return items.every((item, n) => {
    const before = n === 0 ? undefined : items.at(n - 1);
    if (before === undefined) return true;
    const gap = Date.parse(at(item)) - Date.parse(at(before));
    return direction === "asc" ? gap >= 0 : gap <= 0;
  });
}

/** Each record once: ids are React keys in the portal. */
const uniqueIds = (items: readonly Readonly<{ id: string }>[]) => new Set(items.map((i) => i.id)).size === items.length;

/**
 * Longest subject and description Melp accepts, in user-perceived characters
 * (an emoji or accented letter counts once). This contract is their one
 * source: the B-11 API validates with the same schema, so portal and API
 * cannot disagree. The values are draft limits for Melp support to confirm
 * when B-11 is built (docs/PHASES.md, UI-11); change them here only.
 */
export const SupportCaseLimits = { subject: 120, description: 5000 } as const;

/** What a case is about, so Melp routes it to the right team. */
export const SupportTopicSchema = z.enum([
  "account",
  "deals",
  "quotes_orders",
  "earnings",
  "enablement",
  "brand",
  "affiliate_links",
  "technical",
  "other",
]);
export type SupportTopic = z.infer<typeof SupportTopicSchema>;

export const SupportCaseStatusSchema = z.enum([
  /** Received; Melp hasn't answered yet. */
  "open",
  /** Melp answered and is waiting for the partner. */
  "waiting_on_partner",
  /** Melp is working on it after the partner's answer. */
  "in_progress",
  /** Melp considers it solved; a reply reopens it. */
  "resolved",
  /** Closed for good. */
  "closed",
]);
export type SupportCaseStatus = z.infer<typeof SupportCaseStatusSchema>;

/** One message on a case. Melp's staff are named by their display name only. */
export const SupportMessageSchema = z.strictObject({
  id: z.string().min(1),
  from: z.enum(["partner", "melp"]),
  authorName: z.string().min(1),
  body: z.string().min(1),
  sentAt: Timestamp,
});
export type SupportMessage = z.infer<typeof SupportMessageSchema>;

export const SupportCaseSchema = z
  .strictObject({
    id: z.uuid(),
    /** The reference Melp quotes in emails, e.g. on a support notice. */
    reference: z.string().min(1),
    subject: z
      .string()
      .min(1)
      .refine((text) => characterCount(text) <= SupportCaseLimits.subject, { message: "subject too long" }),
    topic: SupportTopicSchema,
    status: SupportCaseStatusSchema,
    createdAt: Timestamp,
    updatedAt: Timestamp,
    /** Oldest first; the first is the partner's own description. */
    messages: z
      .array(SupportMessageSchema)
      .min(1)
      .refine(uniqueIds, { message: "each message once" })
      .refine((list) => ordered(list, (m) => m.sentAt, "asc"), { message: "messages oldest first" }),
  })
  .refine((c) => c.messages[0]?.from === "partner", {
    message: "a case starts with the partner's description",
  })
  .refine((c) => c.status !== "waiting_on_partner" || c.messages.at(-1)?.from === "melp", {
    message: "Melp waits on the partner only while its answer is the latest message",
  })
  .refine(
    (c) => {
      const last = c.messages.at(-1);
      return last === undefined || Date.parse(c.updatedAt) >= Date.parse(last.sentAt);
    },
    {
      message: "a case is updated no earlier than its latest message",
    },
  )
  .refine((c) => Date.parse(c.updatedAt) >= Date.parse(c.createdAt), {
    message: "a case is updated no earlier than it was opened",
  });
export type SupportCase = z.infer<typeof SupportCaseSchema>;

/**
 * How to reach Melp support outside the portal. Always present, so a partner
 * with no case, or whose case can't be sent, still has a way through.
 */
export const SupportContactSchema = z.strictObject({
  email: z.email(),
  /** Support hours as Melp publishes them for this partner's region, already in words. */
  hours: z.string().min(1).nullable(),
  /** Melp's target for a first answer, in business hours; null while none is published. */
  firstReplyHours: z.int().min(1).nullable(),
  /** Melp's help centre, when there is one. */
  helpUrl: HttpsUrl.nullable(),
});
export type SupportContact = z.infer<typeof SupportContactSchema>;

/** GET /support-cases — the organization's cases, newest activity first, and how else to reach Melp. */
export const SupportCasesResponseSchema = z.strictObject({
  /** The API's decision: this member may open a case now. */
  canCreate: z.boolean(),
  contact: SupportContactSchema,
  items: z
    .array(SupportCaseSchema)
    .refine(uniqueIds, { message: "each case once" })
    .refine((list) => ordered(list, (c) => c.updatedAt, "desc"), { message: "newest activity first" }),
  refreshedAt: Timestamp,
});
export type SupportCasesResponse = z.infer<typeof SupportCasesResponseSchema>;

/** Field rules the portal checks before sending, and the API checks again. */
export const SupportCaseFieldSchemas = {
  subject: boundedText(1, SupportCaseLimits.subject),
  topic: SupportTopicSchema,
  description: boundedText(1, SupportCaseLimits.description),
} as const;

/** POST /support-cases. */
export const SupportCaseCreateSchema = z.strictObject(SupportCaseFieldSchemas);
export type SupportCaseCreate = z.infer<typeof SupportCaseCreateSchema>;
