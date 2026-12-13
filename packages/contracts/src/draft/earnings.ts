import { z } from "zod";
import { CurrencyCodeSchema, MoneySchema } from "./quotes.js";

/*
 * DRAFT — Earnings (docs/PHASES.md, Module map row 7; built in B-7 with the
 * `ledger`, `payouts` and `commercial-rules` modules). The UI track (UI-7)
 * builds against these shapes with fixtures. Not part of the published
 * OpenAPI document.
 *
 * Endpoints the portal expects (scoped to the active organization; partner
 * admins and partner finance, docs/PHASES.md API row "GET /earnings,
 * GET /ledger, GET /payouts"):
 *   GET /earnings                    → EarningsTotals
 *   GET /ledger?status=&cursor=      → LedgerPage
 *   GET /payouts                     → PayoutsResponse
 *   GET /my-terms                    → MyTermsResponse
 *
 * Read-only: the partner never edits a ledger entry. Every amount, status
 * and eligibility reason is derived by the API from append-only postings,
 * collected cash, the refund hold and tax and bank verification
 * (docs/ARCHITECTURE.md §8); the portal shows them and computes none.
 * Totals and rows are separate reads, so one can fail while the other shows.
 */

const Timestamp = z.iso.datetime({ offset: true });
const Day = z.iso.date();

/** Each record once: ids are React keys in the portal. */
const uniqueIds = (items: readonly Readonly<{ id: string }>[]) => new Set(items.map((i) => i.id)).size === items.length;

/** The calendar day (UTC) of a timestamp, to compare with a Day. */
const dayOf = (timestamp: string) => new Date(timestamp).toISOString().slice(0, 10);

/**
 * An exact signed amount: integer minor units as a decimal string, negative
 * only for a correction that reverses an earlier entry. "-0" is refused.
 */
export const SignedMoneySchema = z.strictObject({
  amountMinor: z.string().regex(/^(0|-?[1-9]\d*)$/),
  currency: CurrencyCodeSchema,
});
export type SignedMoney = z.infer<typeof SignedMoneySchema>;

/** Where money stands, in the order it moves (docs/PRODUCT.md, Earnings ledger). */
export const EarningStatusSchema = z.enum(["accrued", "eligible", "held", "paid"]);
export type EarningStatus = z.infer<typeof EarningStatusSchema>;

/** One currency's totals; every amount is in that currency. */
export const CurrencyTotalsSchema = z
  .strictObject({
    currency: CurrencyCodeSchema,
    accrued: MoneySchema,
    eligible: MoneySchema,
    held: MoneySchema,
    paid: MoneySchema,
  })
  .refine((t) => [t.accrued, t.eligible, t.held, t.paid].every((m) => m.currency === t.currency), {
    message: "every total is in the row's currency",
  });
export type CurrencyTotals = z.infer<typeof CurrencyTotalsSchema>;

/**
 * GET /earnings. While the ledger and payouts do not reconcile, the API sends
 * no totals at all, so the portal can never show a figure (least of all a
 * zero) that the ledger has not confirmed. An empty `currencies` list means
 * nothing has accrued yet.
 */
export const EarningsTotalsSchema = z.discriminatedUnion("reconciliation", [
  z.strictObject({
    reconciliation: z.literal("reconciled"),
    currencies: z
      .array(CurrencyTotalsSchema)
      .refine((rows) => new Set(rows.map((r) => r.currency)).size === rows.length, { message: "each currency once" }),
    refreshedAt: Timestamp,
  }),
  z.strictObject({
    reconciliation: z.literal("failed"),
    /** When the totals last reconciled, if they ever did. */
    lastReconciledAt: Timestamp.nullable(),
    refreshedAt: Timestamp,
  }),
]);
export type EarningsTotals = z.infer<typeof EarningsTotalsSchema>;

/** What an entry came from; `reference` is the API's name for it (a company, an order reference). */
export const EarningSourceSchema = z.strictObject({
  kind: z.enum(["deal", "referral", "order", "affiliate", "adjustment"]),
  reference: z.string().min(1),
  /** The registered deal or referral, when there is one. */
  dealId: z.uuid().nullable(),
});
export type EarningSource = z.infer<typeof EarningSourceSchema>;

/**
 * What must happen next for the entry to move on: the next eligibility
 * reason (docs/PHASES.md, Phase 1 user stories). Dates come from the active
 * payout policy and business calendar.
 */
export const NextStepSchema = z.discriminatedUnion("kind", [
  /** Accrued: Melp has not yet collected the customer's payment. */
  z.strictObject({ kind: z.literal("cash_pending") }),
  /** Accrued: the customer's refund window runs until this day. */
  z.strictObject({ kind: z.literal("refund_hold"), until: Day }),
  /** Accrued: the account's tax and bank details are not verified yet. */
  z.strictObject({ kind: z.literal("verification") }),
  /** Eligible: below the payout minimum, carried forward to a later run. */
  z.strictObject({ kind: z.literal("below_minimum") }),
  /** Eligible: included in the payout run on this day. */
  z.strictObject({ kind: z.literal("next_payout"), on: Day }),
  /** Held by Melp, with why. */
  z.strictObject({ kind: z.literal("held"), reason: z.enum(["review", "dispute", "compliance"]) }),
  /** Paid in this payout. */
  z.strictObject({ kind: z.literal("paid"), payoutId: z.uuid(), paidOn: Day }),
]);
export type NextStep = z.infer<typeof NextStepSchema>;

/** The next steps each status may carry. */
export const NEXT_STEPS_FOR_STATUS: Readonly<Record<EarningStatus, readonly NextStep["kind"][]>> = {
  accrued: ["cash_pending", "refund_hold", "verification"],
  eligible: ["below_minimum", "next_payout"],
  held: ["held"],
  paid: ["paid"],
};

/** One posting as the partner sees it. Never edited: a correction is a new, negative entry that names the one it reverses. */
/** The entry a correction reverses, as the partner saw it. */
/** Short reference shown to people for one ledger entry, e.g. on a call with Melp finance. */
const EntryReference = z.string().min(1).max(32);

export const ReversedEntrySchema = z.strictObject({
  id: z.uuid(),
  reference: EntryReference,
  postedAt: Timestamp,
  amount: MoneySchema,
});
export type ReversedEntry = z.infer<typeof ReversedEntrySchema>;

export const LedgerEntrySchema = z
  .strictObject({
    id: z.uuid(),
    reference: EntryReference,
    postedAt: Timestamp,
    amount: SignedMoneySchema,
    status: EarningStatusSchema,
    source: EarningSourceSchema,
    next: NextStepSchema,
    /**
     * The entry this one reverses, for a correction: enough for the partner to
     * tell it apart from other entries for the same source, even when it is on
     * another page.
     */
    reversalOf: ReversedEntrySchema.nullable(),
  })
  .refine((e) => NEXT_STEPS_FOR_STATUS[e.status].includes(e.next.kind), {
    message: "the next step must fit the status",
  })
  .refine((e) => e.amount.amountMinor.startsWith("-") === (e.reversalOf !== null), {
    message: "an amount is negative exactly when it reverses an earlier entry",
  })
  .refine(
    (e) =>
      e.reversalOf === null ||
      (e.reversalOf.id !== e.id &&
        e.reversalOf.reference !== e.reference &&
        Date.parse(e.reversalOf.postedAt) <= Date.parse(e.postedAt)),
    {
      message: "an entry reverses another, earlier entry",
    },
  )
  .refine(
    (e) =>
      e.reversalOf === null ||
      (e.reversalOf.amount.currency === e.amount.currency &&
        `-${e.reversalOf.amount.amountMinor}` === e.amount.amountMinor),
    {
      message: "a correction is the exact negative of the entry it reverses, in its currency",
    },
  );
export type LedgerEntry = z.infer<typeof LedgerEntrySchema>;

/** GET /ledger — newest first, a page at a time; `nextCursor` is null on the last page. */
export const LedgerPageSchema = z.strictObject({
  items: z.array(LedgerEntrySchema).refine(uniqueIds, { message: "each entry once" }),
  nextCursor: z.string().min(1).nullable(),
  refreshedAt: Timestamp,
});
export type LedgerPage = z.infer<typeof LedgerPageSchema>;

export const PayoutStatusSchema = z.enum(["preparing", "scheduled", "paid", "failed"]);
export type PayoutStatus = z.infer<typeof PayoutStatusSchema>;

/** A payout of eligible earnings for one period and currency; prepared manually in Phase 1. */
export const PayoutSchema = z
  .strictObject({
    id: z.uuid(),
    periodStart: Day,
    periodEnd: Day,
    amount: MoneySchema,
    status: PayoutStatusSchema,
    /** The day the payout is sent, once scheduled. */
    scheduledOn: Day.nullable(),
    paidOn: Day.nullable(),
    /** Melp's payment reference, once paid. */
    reference: z.string().min(1).nullable(),
    /** Why a payout failed; the money stays eligible for the next run. */
    failure: z.enum(["bank_rejected", "verification", "other"]).nullable(),
  })
  .refine((p) => p.periodStart <= p.periodEnd, {
    message: "a period starts before it ends",
  })
  .refine((p) => p.status === "paid" || (p.status === "scheduled") === (p.scheduledOn !== null), {
    message: "a scheduled payout has a send day; one still preparing or failed has none",
  })
  .refine((p) => (p.status === "paid") === (p.paidOn !== null) && (p.status === "paid") === (p.reference !== null), {
    message: "a paid payout, and only a paid one, has a paid day and Melp's payment reference",
  })
  .refine((p) => (p.status === "failed") === (p.failure !== null), {
    message: "only a failed payout has a failure reason",
  });
export type Payout = z.infer<typeof PayoutSchema>;

/** GET /payouts — newest first. */
export const PayoutsResponseSchema = z.strictObject({
  items: z.array(PayoutSchema).refine(uniqueIds, { message: "each payout once" }),
  /** The next payout run, from the payout policy's cadence; null when none is planned. */
  nextRunOn: Day.nullable(),
  refreshedAt: Timestamp,
});
export type PayoutsResponse = z.infer<typeof PayoutsResponseSchema>;

/** A rate in basis points (1% = 100). */
/** A rate in basis points as the approved schedule states it; any cap is the commercial rule's to apply, not the response's. */
const Bps = z.int().min(0);

const TermsVersionBase = {
  id: z.uuid(),
  /** The rule set's name, as Melp's admin app names it. */
  name: z.string().min(1),
  version: z.int().min(1),
  effectiveFrom: Day,
  /** The day a later version takes over; null while this one is current. */
  effectiveTo: Day.nullable(),
  approvedAt: Timestamp,
};

/**
 * One approved terms version that has started. The API never sends a draft,
 * an unapproved version or one whose start day is still ahead.
 */
export const TermsVersionSchema = z
  .discriminatedUnion("kind", [
    z.strictObject({
      ...TermsVersionBase,
      kind: z.literal("commission"),
      /** Each rate as the commission schedule labels it. */
      rates: z
        .array(z.strictObject({ id: z.string().min(1), label: z.string().min(1), bps: Bps }))
        .min(1)
        .refine(uniqueIds, { message: "each rate once" }),
    }),
    z.strictObject({
      ...TermsVersionBase,
      kind: z.literal("payout_policy"),
      minimum: MoneySchema,
      cadence: z.enum(["monthly", "quarterly"]),
      refundHoldDays: z.int().min(0),
    }),
  ])
  .refine((v) => v.effectiveTo === null || v.effectiveFrom < v.effectiveTo, {
    message: "a version ends after it starts",
  });
export type TermsVersion = z.infer<typeof TermsVersionSchema>;

/** GET /my-terms — current versions first. */
export const MyTermsResponseSchema = z
  .strictObject({
    versions: z.array(TermsVersionSchema).refine(uniqueIds, { message: "each version once" }),
    refreshedAt: Timestamp,
  })
  .refine(
    (r) =>
      r.versions.every(
        (v) => v.effectiveFrom <= dayOf(r.refreshedAt) && Date.parse(v.approvedAt) <= Date.parse(r.refreshedAt),
      ),
    {
      message: "only approved versions that have started",
    },
  );
export type MyTermsResponse = z.infer<typeof MyTermsResponseSchema>;
