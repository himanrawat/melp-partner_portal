import { z } from "zod";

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

/** Each record once: ids are React keys in the portal. */
const uniqueIds = (items: readonly Readonly<{ id: string }>[]) => new Set(items.map((i) => i.id)).size === items.length;

/** Longest subject and description Melp accepts, in UTF-16 code units (the browser's maxLength counts the same way). */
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

export const SupportCaseSchema = z.strictObject({
  id: z.uuid(),
  /** The reference Melp quotes in emails, e.g. on a support notice. */
  reference: z.string().min(1),
  subject: z.string().min(1).max(SupportCaseLimits.subject),
  topic: SupportTopicSchema,
  status: SupportCaseStatusSchema,
  createdAt: Timestamp,
  updatedAt: Timestamp,
  /** Oldest first; the first is the partner's own description. */
  messages: z.array(SupportMessageSchema).min(1).refine(uniqueIds, { message: "each message once" }),
}).refine((c) => c.messages[0]?.from === "partner", {
  message: "a case starts with the partner's description",
}).refine((c) => c.status !== "waiting_on_partner" || c.messages.some((m) => m.from === "melp"), {
  message: "Melp waits on the partner only after answering",
}).refine((c) => Date.parse(c.updatedAt) >= Date.parse(c.createdAt), {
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
  items: z.array(SupportCaseSchema).refine(uniqueIds, { message: "each case once" }),
  refreshedAt: Timestamp,
});
export type SupportCasesResponse = z.infer<typeof SupportCasesResponseSchema>;

/** Field rules the portal checks before sending, and the API checks again. */
export const SupportCaseFieldSchemas = {
  subject: z.string().trim().min(1).max(SupportCaseLimits.subject),
  topic: SupportTopicSchema,
  description: z.string().trim().min(1).max(SupportCaseLimits.description),
} as const;

/** POST /support-cases. */
export const SupportCaseCreateSchema = z.strictObject(SupportCaseFieldSchemas);
export type SupportCaseCreate = z.infer<typeof SupportCaseCreateSchema>;
