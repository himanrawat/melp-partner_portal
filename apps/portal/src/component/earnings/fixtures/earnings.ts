import type { EarningsTotals, LedgerEntry, MyTermsResponse, PayoutsResponse } from "@melp/contracts/draft";

/*
 * Development preview only (earnings-dev-preview.tsx); never imported by a
 * production page. Fictional companies on no real domain; every amount, rate,
 * minimum and hold length is a sample, not Melp's terms or anyone's earnings.
 */

export type SampleId = "sample" | "multi_currency" | "nothing_yet" | "unreconciled";

export type EarningsSample = Readonly<{
  totals: EarningsTotals;
  ledger: readonly LedgerEntry[];
  payouts: PayoutsResponse;
  terms: MyTermsResponse;
}>;

const DAY = 86_400_000;
const day = (now: Date, days: number) => new Date(now.getTime() + days * DAY).toISOString().slice(0, 10);
const at = (now: Date, days: number) => new Date(now.getTime() + days * DAY).toISOString();
const uuid = (n: number) => `3c9e1f4a-6b2d-4e7f-8a1c-${String(n).padStart(12, "0")}`;
const usd = (amountMinor: string) => ({ amountMinor, currency: "USD" });
const eur = (amountMinor: string) => ({ amountMinor, currency: "EUR" });
const DEAL = (n: number) => `5e2c7a90-1b3d-4f5e-8a6c-${String(n).padStart(12, "0")}`;

function sampleLedger(now: Date): LedgerEntry[] {
  const deal = (reference: string, n: number) => ({ kind: "deal" as const, reference, dealId: DEAL(n) });
  return [
    {
      id: uuid(1),
      reference: "SAMPLE-LE-0001",
      postedAt: at(now, -1),
      amount: usd("42000"),
      status: "accrued",
      source: deal("Brennwald Freight", 1),
      next: { kind: "cash_pending" },
      reversalOf: null,
    },
    {
      id: uuid(2),
      reference: "SAMPLE-LE-0002",
      postedAt: at(now, -3),
      amount: usd("18500"),
      status: "accrued",
      source: { kind: "referral", reference: "Marisol Health Network", dealId: DEAL(2) },
      next: { kind: "refund_hold", until: day(now, 41) },
      reversalOf: null,
    },
    {
      id: uuid(3),
      reference: "SAMPLE-LE-0003",
      postedAt: at(now, -6),
      amount: usd("-7500"),
      status: "accrued",
      source: deal("Kestrel Engineering", 3),
      next: { kind: "refund_hold", until: day(now, 38) },
      reversalOf: { id: uuid(9), reference: "SAMPLE-LE-0009", postedAt: at(now, -40), amount: usd("7500") },
    },
    {
      id: uuid(4),
      reference: "SAMPLE-LE-0004",
      postedAt: at(now, -9),
      amount: usd("26000"),
      status: "held",
      source: deal("Oakridge Logistics", 4),
      next: { kind: "held", reason: "dispute" },
      reversalOf: null,
    },
    {
      id: uuid(5),
      reference: "SAMPLE-LE-0005",
      postedAt: at(now, -14),
      amount: usd("31250"),
      status: "eligible",
      source: { kind: "order", reference: "Sample order SO-1042", dealId: null },
      next: { kind: "next_payout", on: day(now, 9) },
      reversalOf: null,
    },
    {
      id: uuid(6),
      reference: "SAMPLE-LE-0006",
      postedAt: at(now, -20),
      amount: usd("4800"),
      status: "eligible",
      source: { kind: "affiliate", reference: "Sample affiliate link", dealId: null },
      next: { kind: "below_minimum" },
      reversalOf: null,
    },
    {
      id: uuid(7),
      reference: "SAMPLE-LE-0007",
      postedAt: at(now, -27),
      amount: usd("12000"),
      status: "accrued",
      source: deal("Larkspur Studios", 5),
      next: { kind: "verification" },
      reversalOf: null,
    },
    {
      id: uuid(8),
      reference: "SAMPLE-LE-0008",
      postedAt: at(now, -33),
      amount: usd("2500"),
      status: "held",
      source: { kind: "adjustment", reference: "Sample adjustment", dealId: null },
      next: { kind: "held", reason: "review" },
      reversalOf: null,
    },
    {
      id: uuid(9),
      reference: "SAMPLE-LE-0009",
      postedAt: at(now, -40),
      amount: usd("7500"),
      status: "accrued",
      source: deal("Kestrel Engineering", 3),
      next: { kind: "refund_hold", until: day(now, 38) },
      reversalOf: null,
    },
    {
      id: uuid(10),
      reference: "SAMPLE-LE-0010",
      postedAt: at(now, -52),
      amount: usd("56000"),
      status: "paid",
      source: deal("Brennwald Freight", 1),
      next: { kind: "paid", payoutId: uuid(101), paidOn: day(now, -22) },
      reversalOf: null,
    },
    {
      id: uuid(11),
      reference: "SAMPLE-LE-0011",
      postedAt: at(now, -61),
      amount: usd("21000"),
      status: "paid",
      source: { kind: "referral", reference: "Fernhill Dental", dealId: DEAL(6) },
      next: { kind: "paid", payoutId: uuid(101), paidOn: day(now, -22) },
      reversalOf: null,
    },
    {
      id: uuid(12),
      reference: "SAMPLE-LE-0012",
      postedAt: at(now, -88),
      amount: usd("39000"),
      status: "paid",
      source: deal("Oakridge Logistics", 4),
      next: { kind: "paid", payoutId: uuid(102), paidOn: day(now, -53) },
      reversalOf: null,
    },
  ];
}

function samplePayouts(now: Date): PayoutsResponse {
  return {
    nextRunOn: day(now, 9),
    refreshedAt: now.toISOString(),
    items: [
      {
        id: uuid(103),
        periodStart: day(now, -30),
        periodEnd: day(now, -1),
        amount: usd("31250"),
        status: "preparing",
        scheduledOn: null,
        paidOn: null,
        reference: null,
        failure: null,
      },
      {
        id: uuid(104),
        periodStart: day(now, -60),
        periodEnd: day(now, -31),
        amount: usd("9900"),
        status: "failed",
        scheduledOn: null,
        paidOn: null,
        reference: null,
        failure: "bank_rejected",
      },
      {
        id: uuid(101),
        periodStart: day(now, -60),
        periodEnd: day(now, -31),
        amount: usd("77000"),
        status: "paid",
        scheduledOn: day(now, -22),
        paidOn: day(now, -22),
        reference: "SAMPLE-PAY-0002",
        failure: null,
      },
      {
        id: uuid(102),
        periodStart: day(now, -90),
        periodEnd: day(now, -61),
        amount: usd("39000"),
        status: "paid",
        scheduledOn: day(now, -53),
        paidOn: day(now, -53),
        reference: "SAMPLE-PAY-0001",
        failure: null,
      },
    ],
  };
}

function sampleTerms(now: Date): MyTermsResponse {
  return {
    refreshedAt: now.toISOString(),
    versions: [
      {
        id: uuid(201),
        kind: "commission",
        name: "Sample commission schedule",
        version: 2,
        effectiveFrom: day(now, -45),
        effectiveTo: null,
        approvedAt: at(now, -60),
        rates: [
          { id: "sample-a", label: "Sample rate A, first year", bps: 1500 },
          { id: "sample-b", label: "Sample rate B, renewals", bps: 750 },
          { id: "sample-c", label: "Sample referral rate", bps: 1000 },
        ],
      },
      {
        id: uuid(202),
        kind: "payout_policy",
        name: "Sample payout policy",
        version: 1,
        effectiveFrom: day(now, -200),
        effectiveTo: null,
        approvedAt: at(now, -210),
        minimum: usd("10000"),
        cadence: "monthly",
        refundHoldDays: 60,
      },
      {
        id: uuid(203),
        kind: "commission",
        name: "Sample commission schedule",
        version: 1,
        effectiveFrom: day(now, -200),
        effectiveTo: day(now, -45),
        approvedAt: at(now, -210),
        rates: [{ id: "sample-a", label: "Sample rate A, first year", bps: 1250 }],
      },
    ],
  };
}

export function sample(id: SampleId, now: Date): EarningsSample {
  const refreshedAt = now.toISOString();
  if (id === "nothing_yet") {
    return {
      totals: { reconciliation: "reconciled", currencies: [], refreshedAt },
      ledger: [],
      payouts: { items: [], nextRunOn: null, refreshedAt },
      terms: sampleTerms(now),
    };
  }
  const usdTotals = {
    currency: "USD",
    accrued: usd("80500"),
    eligible: usd("36050"),
    held: usd("28500"),
    paid: usd("116000"),
  };
  const base = { ledger: sampleLedger(now), payouts: samplePayouts(now), terms: sampleTerms(now) };
  if (id === "unreconciled")
    return { ...base, totals: { reconciliation: "failed", lastReconciledAt: at(now, -2), refreshedAt } };
  if (id === "multi_currency") {
    const eurTotals = {
      currency: "EUR",
      accrued: eur("12000"),
      eligible: eur("0"),
      held: eur("0"),
      paid: eur("45000"),
    };
    return { ...base, totals: { reconciliation: "reconciled", currencies: [usdTotals, eurTotals], refreshedAt } };
  }
  return { ...base, totals: { reconciliation: "reconciled", currencies: [usdTotals], refreshedAt } };
}
