import { z } from "zod";
import { CustomerAccessSchema } from "./customers.js";
import { CountryRegionSchema } from "../onboarding.js";
import { boundedText } from "../text.js";

/*
 * DRAFT — Quotes and orders, manual and finance-approved (docs/PHASES.md,
 * Module map row 6; built in B-6 with `quote` and `manual_order`). The UI
 * track (UI-6) builds against these shapes with fixtures. Not part of the
 * published OpenAPI document.
 *
 * Endpoints the portal expects (scoped to the active organization):
 *   GET  /quotes?status=&q=         → QuoteListResponse
 *   GET  /quotes/:id                → QuoteDetail
 *   POST /quotes                    QuoteRequest → QuoteDetail
 *   POST /quotes/:id/activity       QuoteReplyRequest → QuoteDetail
 *   POST /quotes/:id/withdraw       {} → QuoteDetail
 *   POST /quotes/:id/document       {} → QuoteDetail (asks Melp to make the quote document again)
 *
 * A partner requests; Melp finance prices and decides in the admin app (a
 * different person from the requester, docs/ARCHITECTURE.md §6); only an
 * approved quote can become a manual order, which a Melp operator creates.
 * Prices, discounts and totals come from the approved price book and
 * discount schedule as the API computed them: the partner never types a
 * price, and none is shown before finance approves. Whether the account may
 * use quotes is the same pilot reseller grant as Customers.
 */

const Timestamp = z.iso.datetime({ offset: true });
const Day = z.iso.date();
const HttpsUrl = z.url({ protocol: /^https$/ });
const Note = boundedText(1, 2000);

/**
 * An exact amount: integer minor units as a decimal string (so no amount is
 * rounded by a JavaScript number) and an ISO 4217 currency code. Quote
 * amounts are never negative.
 */
/**
 * ISO 4217 codes as the runtime's ICU data knows them (ECMA-402
 * `Intl.supportedValuesOf`), so an unassigned code such as ZZZ is refused
 * without a copied list that could drift from the formatter.
 */
const CURRENCIES: ReadonlySet<string> = new Set(Intl.supportedValuesOf("currency"));

export const CurrencyCodeSchema = z
  .string()
  .regex(/^[A-Z]{3}$/)
  .refine((code) => CURRENCIES.has(code), { message: "an ISO 4217 currency code" });

export const MoneySchema = z.strictObject({
  amountMinor: z.string().regex(/^(0|[1-9]\d*)$/),
  currency: CurrencyCodeSchema,
});
export type Money = z.infer<typeof MoneySchema>;

/** A discount in basis points (1% = 100), at most the whole price. */
const Bps = z.int().min(0).max(10_000);

/** Whether this account may use quotes, and if not, why: the pilot reseller grant. */
export const QuoteAccessSchema = CustomerAccessSchema;
export type QuoteAccess = z.infer<typeof QuoteAccessSchema>;

export const QuoteStatusSchema = z.enum([
  "requested",
  "in_review",
  "changes_requested",
  "approved",
  "rejected",
  "withdrawn",
  "expired",
]);
export type QuoteStatus = z.infer<typeof QuoteStatusSchema>;

/** The manual order made from an approved quote, by a Melp operator. */
export const OrderStateSchema = z.enum(["none", "pending", "created", "cancelled"]);
export type OrderState = z.infer<typeof OrderStateSchema>;

/** Each record once: ids are React keys and links in the portal. */
const uniqueIds = (items: readonly Readonly<{ id: string }>[]) => new Set(items.map((i) => i.id)).size === items.length;

/** What a new request may name, from the price book and this account's records. */
export const RequestOptionsSchema = z.strictObject({
  /** Products in the approved price book, each with the terms (in months) it is sold on. */
  products: z
    .array(
      z.strictObject({
        id: z.string().min(1),
        name: z.string().min(1),
        termsMonths: z
          .array(z.int().min(1))
          .min(1)
          .refine((terms) => new Set(terms).size === terms.length, { message: "each term once" }),
      }),
    )
    .min(1)
    .refine(uniqueIds, { message: "each product once" }),
  /** This account's assigned customers (the Customers grant). */
  customers: z
    .array(z.strictObject({ id: z.uuid(), name: z.string().min(1) }))
    .refine(uniqueIds, { message: "each customer once" }),
  /** Accepted deals a quote may be linked to. */
  deals: z
    .array(z.strictObject({ id: z.uuid(), company: z.string().min(1) }))
    .refine(uniqueIds, { message: "each deal once" }),
});
export type RequestOptions = z.infer<typeof RequestOptionsSchema>;

/** Whether this person may request a quote now, with what, and if not, why. */
export const RequestPermissionSchema = z.discriminatedUnion("allowed", [
  z.strictObject({ allowed: z.literal(true), options: RequestOptionsSchema }),
  z.strictObject({
    allowed: z.literal(false),
    reason: z.enum(["not_pilot", "track", "role", "onboarding", "price_book"]),
  }),
]);
export type RequestPermission = z.infer<typeof RequestPermissionSchema>;

/**
 * The finance decisions each status may carry. `failed` (a decision Melp
 * could not record and is retrying) leaves the request where it was. A quote
 * expires only after approval, past its validity date; a withdrawn one was
 * withdrawn before approval.
 */
export const DECISIONS_FOR_STATUS: Readonly<Record<QuoteStatus, readonly Decision["state"][]>> = {
  requested: ["waiting", "failed"],
  in_review: ["waiting", "failed"],
  changes_requested: ["changes_requested"],
  approved: ["approved"],
  rejected: ["rejected"],
  withdrawn: ["waiting", "changes_requested", "failed"],
  expired: ["approved"],
};

/** Statuses in which a request may still be withdrawn: before approval, and not ended. */
const WITHDRAWABLE: ReadonlySet<QuoteStatus> = new Set(["requested", "in_review", "changes_requested"]);

/**
 * The API decides what a person may do; it never offers an action the quote's
 * state rules out: a reply only to finance's request for changes, a
 * withdrawal only before approval, a new document only for an approved quote
 * whose document failed.
 */
function actionsFit(
  status: QuoteStatus,
  decision: Decision["state"],
  document: QuoteDocument["state"],
  actions: Readonly<{ reply: boolean; withdraw: boolean; retryDocument: boolean }>,
): boolean {
  if (actions.reply && status !== "changes_requested") return false;
  if (actions.withdraw && !WITHDRAWABLE.has(status)) return false;
  return !actions.retryDocument || (decision === "approved" && document === "failed");
}

/** Statuses that follow approval: only these carry a price, a document or an order. */
const PRICED: ReadonlySet<QuoteStatus> = new Set(["approved", "expired"]);

export const QuoteSummarySchema = z
  .strictObject({
    id: z.uuid(),
    /** Melp's quote reference, shown to people. */
    reference: z.string().min(1),
    customer: z.string().min(1),
    status: QuoteStatusSchema,
    order: OrderStateSchema,
    /** Null until finance approves the price. */
    total: MoneySchema.nullable(),
    updatedAt: Timestamp,
  })
  .refine((s) => (PRICED.has(s.status) ? s.total !== null : s.total === null && s.order === "none"), {
    message: "a total and an order follow approval; an approved or expired quote has its total",
  });
export type QuoteSummary = z.infer<typeof QuoteSummarySchema>;

/** GET /quotes — the list, its total and its refresh time arrive together. */
export const QuoteListResponseSchema = z
  .strictObject({
    access: QuoteAccessSchema,
    request: RequestPermissionSchema,
    items: z.array(QuoteSummarySchema).refine(uniqueIds, { message: "each quote once" }),
    /** Quotes matching the current status filter and search. */
    total: z.int().min(0),
    refreshedAt: Timestamp,
  })
  .refine((list) => list.access.granted || (list.items.length === 0 && list.total === 0 && !list.request.allowed), {
    message: "an account without the pilot grant receives no quotes and cannot request one",
  })
  .refine((list) => list.items.length === list.total, { message: "the list is not paged: every match is returned" });
export type QuoteListResponse = z.infer<typeof QuoteListResponseSchema>;

export const QuoteLineSchema = z.strictObject({
  id: z.uuid(),
  productId: z.string().min(1),
  product: z.string().min(1),
  quantity: z.int().min(1),
  termMonths: z.int().min(1),
  /** The three amounts are null until finance approves, then all present. */
  unitPrice: MoneySchema.nullable(),
  discountBps: Bps.nullable(),
  total: MoneySchema.nullable(),
});
export type QuoteLine = z.infer<typeof QuoteLineSchema>;

/** Melp finance's decision; `failed` means it could not be recorded and Melp is retrying, with the request kept. */
export const DecisionSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("waiting"), dueBy: Timestamp.nullable() }),
  z.strictObject({ state: z.literal("approved"), at: Timestamp, by: z.string().min(1) }),
  z.strictObject({
    state: z.literal("changes_requested"),
    at: Timestamp,
    by: z.string().min(1),
    reason: z.string().min(1),
  }),
  z.strictObject({ state: z.literal("rejected"), at: Timestamp, by: z.string().min(1), reason: z.string().min(1) }),
  z.strictObject({ state: z.literal("failed"), at: Timestamp }),
]);
export type Decision = z.infer<typeof DecisionSchema>;

/** The quote document Melp makes once finance approves. */
export const QuoteDocumentSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("none") }),
  z.strictObject({ state: z.literal("generating"), since: Timestamp }),
  z.strictObject({ state: z.literal("ready"), url: HttpsUrl, version: z.int().min(1), at: Timestamp }),
  z.strictObject({ state: z.literal("failed"), at: Timestamp }),
]);
export type QuoteDocument = z.infer<typeof QuoteDocumentSchema>;

export const OrderSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("none") }),
  z.strictObject({ state: z.literal("pending"), since: Timestamp }),
  z.strictObject({ state: z.literal("created"), reference: z.string().min(1), at: Timestamp }),
  z.strictObject({ state: z.literal("cancelled"), at: Timestamp, reason: z.string().min(1) }),
]);
export type Order = z.infer<typeof OrderSchema>;

export const QuoteActivitySchema = z.strictObject({
  id: z.uuid(),
  at: Timestamp,
  actor: z.enum(["partner", "melp"]),
  who: z.string().min(1),
  text: z.string().min(1),
});
export type QuoteActivity = z.infer<typeof QuoteActivitySchema>;

const amountsOf = (detail: { lines: readonly QuoteLine[]; total: Money | null }) => [
  ...detail.lines.flatMap((l) => [l.unitPrice, l.total]),
  detail.total,
];

/** GET /quotes/:id */
export const QuoteDetailSchema = z
  .strictObject({
    ...QuoteSummarySchema.shape,
    order: OrderSchema,
    customerId: z.uuid().nullable(),
    dealId: z.uuid().nullable(),
    requestedBy: z.string().min(1),
    requestedAt: Timestamp,
    startOn: Day,
    /** Set by finance on approval: the last day the priced quote can become an order. */
    validUntil: Day.nullable(),
    note: z.string().nullable(),
    lines: z.array(QuoteLineSchema).min(1).refine(uniqueIds, { message: "each line once" }),
    decision: DecisionSchema,
    document: QuoteDocumentSchema,
    activity: z.array(QuoteActivitySchema).refine(uniqueIds, { message: "each activity entry once" }),
    /** What this person may do next, decided by the API. */
    actions: z.strictObject({ reply: z.boolean(), withdraw: z.boolean(), retryDocument: z.boolean() }),
    refreshedAt: Timestamp,
  })
  .refine(
    (q) => {
      const amounts = amountsOf(q);
      const discounts = q.lines.map((l) => l.discountBps);
      if (q.decision.state !== "approved")
        return amounts.every((a) => a === null) && discounts.every((d) => d === null);
      return amounts.every((a) => a !== null) && discounts.every((d) => d !== null);
    },
    { message: "prices appear only once finance approves, and then on every line" },
  )
  .refine(
    (q) => {
      const currencies = new Set(amountsOf(q).flatMap((a) => (a === null ? [] : [a.currency])));
      return currencies.size <= 1;
    },
    { message: "a quote is in one currency" },
  )
  .refine(
    (q) => {
      // finance sets the validity date when it approves (an expired quote was approved, so it has one too)
      if (q.decision.state === "approved") return q.validUntil !== null;
      return q.document.state === "none" && q.order.state === "none" && q.validUntil === null;
    },
    { message: "a document, an order and a validity date follow approval, which always sets the date" },
  )
  .refine((q) => DECISIONS_FOR_STATUS[q.status].includes(q.decision.state), { message: "status and decision agree" })
  .refine((q) => new Set(q.lines.map((l) => l.productId)).size === q.lines.length, { message: "one line per product" })
  .refine((q) => actionsFit(q.status, q.decision.state, q.document.state, q.actions), {
    message: "the actions offered fit the quote's state",
  });
export type QuoteDetail = z.infer<typeof QuoteDetailSchema>;

/** Who the quote is for: an assigned customer, or a new company. */
export const QuoteCustomerSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("existing"), customerId: z.uuid() }),
  z.strictObject({ kind: z.literal("new"), company: boundedText(1, 200), country: CountryRegionSchema }),
]);

/** Each request field's own schema, so the form checks what the API checks. */
export const QuoteFieldSchemas = {
  customerId: z.uuid(),
  company: boundedText(1, 200),
  country: CountryRegionSchema,
  dealId: z.uuid(),
  productId: z.string().min(1),
  quantity: z.int().min(1),
  termMonths: z.int().min(1),
  startOn: Day,
  note: Note,
} as const;

/** POST /quotes — the partner names what and for whom; Melp finance prices it. */
export const QuoteRequestSchema = z
  .strictObject({
    customer: QuoteCustomerSchema,
    dealId: z.uuid().nullable(),
    lines: z
      .array(
        z.strictObject({
          productId: QuoteFieldSchemas.productId,
          quantity: QuoteFieldSchemas.quantity,
          termMonths: QuoteFieldSchemas.termMonths,
        }),
      )
      .min(1),
    startOn: Day,
    note: Note.nullable(),
  })
  .refine((r) => new Set(r.lines.map((l) => l.productId)).size === r.lines.length, {
    message: "one line per product",
    path: ["lines"],
  });
export type QuoteRequest = z.infer<typeof QuoteRequestSchema>;

/** POST /quotes/:id/activity — the partner's answer when finance asks for changes. */
export const QuoteReplyRequestSchema = z.strictObject({ note: Note });
export type QuoteReplyRequest = z.infer<typeof QuoteReplyRequestSchema>;
