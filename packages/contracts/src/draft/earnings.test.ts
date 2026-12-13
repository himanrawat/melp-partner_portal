import { describe, expect, it } from "vitest";
import {
  EarningsTotalsSchema,
  LedgerEntrySchema,
  LedgerPageSchema,
  MyTermsResponseSchema,
  PayoutSchema,
} from "./earnings.js";

const AT = "2026-12-12T09:00:00Z";
const usd = (amountMinor: string) => ({ amountMinor, currency: "USD" });
const ID = (n: number) => `6f1a2b3c-4d5e-4f60-8a1b-${String(n).padStart(12, "0")}`;

describe("EarningsTotalsSchema", () => {
  const row = { currency: "USD", accrued: usd("1000"), eligible: usd("0"), held: usd("0"), paid: usd("500") };

  it("accepts reconciled totals per currency", () => {
    expect(
      EarningsTotalsSchema.safeParse({ reconciliation: "reconciled", currencies: [row], refreshedAt: AT }).success,
    ).toBe(true);
    expect(
      EarningsTotalsSchema.safeParse({ reconciliation: "reconciled", currencies: [], refreshedAt: AT }).success,
    ).toBe(true);
  });

  it("carries no figures while reconciliation has failed", () => {
    expect(
      EarningsTotalsSchema.safeParse({ reconciliation: "failed", lastReconciledAt: null, refreshedAt: AT }).success,
    ).toBe(true);
    expect(
      EarningsTotalsSchema.safeParse({
        reconciliation: "failed",
        lastReconciledAt: null,
        currencies: [row],
        refreshedAt: AT,
      }).success,
    ).toBe(false);
  });

  it("refuses mixed currencies and repeated currencies", () => {
    const mixed = { ...row, held: { amountMinor: "10", currency: "EUR" } };
    expect(
      EarningsTotalsSchema.safeParse({ reconciliation: "reconciled", currencies: [mixed], refreshedAt: AT }).success,
    ).toBe(false);
    expect(
      EarningsTotalsSchema.safeParse({ reconciliation: "reconciled", currencies: [row, row], refreshedAt: AT }).success,
    ).toBe(false);
  });
});

describe("LedgerEntrySchema", () => {
  const entry = {
    id: ID(1),
    reference: "LE-1",
    postedAt: AT,
    amount: usd("2500"),
    status: "accrued",
    source: { kind: "deal", reference: "Northwind Test", dealId: ID(9) },
    next: { kind: "refund_hold", until: "2027-01-20" },
    reversalOf: null,
  };

  it("accepts an entry whose next step fits its status", () => {
    expect(LedgerEntrySchema.safeParse(entry).success).toBe(true);
    expect(
      LedgerEntrySchema.safeParse({
        ...entry,
        status: "paid",
        next: { kind: "paid", payoutId: ID(5), paidOn: "2026-12-01" },
      }).success,
    ).toBe(true);
  });

  it("refuses a next step that contradicts the status", () => {
    expect(LedgerEntrySchema.safeParse({ ...entry, status: "paid" }).success).toBe(false);
    expect(
      LedgerEntrySchema.safeParse({ ...entry, status: "eligible", next: { kind: "held", reason: "review" } }).success,
    ).toBe(false);
  });

  it("allows a negative amount only for a correction", () => {
    expect(LedgerEntrySchema.safeParse({ ...entry, amount: usd("-2500") }).success).toBe(false);
    expect(
      LedgerEntrySchema.safeParse({
        ...entry,
        id: ID(2),
        amount: usd("-2500"),
        reference: "LE-2",
        reversalOf: { id: ID(1), reference: "LE-1", postedAt: entry.postedAt, amount: usd("2500") },
      }).success,
    ).toBe(true);
    // an earlier instant written with another offset
    expect(
      LedgerEntrySchema.safeParse({
        ...entry,
        id: ID(2),
        reference: "LE-2",
        postedAt: "2026-12-12T09:00:00Z",
        amount: usd("-2500"),
        reversalOf: { id: ID(1), reference: "LE-1", postedAt: "2026-12-12T10:00:00+02:00", amount: usd("2500") },
      }).success,
    ).toBe(true);
    const reversed = { id: ID(3), reference: "LE-3", postedAt: entry.postedAt, amount: usd("2500") };
    expect(LedgerEntrySchema.safeParse({ ...entry, reversalOf: reversed }).success).toBe(false);
    expect(LedgerEntrySchema.safeParse({ ...entry, amount: usd("-0"), reversalOf: reversed }).success).toBe(false);
    expect(
      LedgerEntrySchema.safeParse({
        ...entry,
        id: ID(2),
        amount: usd("-2500"),
        reversalOf: { ...reversed, postedAt: "2099-01-01T00:00:00Z" },
      }).success,
    ).toBe(false);
    expect(
      LedgerEntrySchema.safeParse({
        ...entry,
        id: ID(2),
        amount: usd("-2500"),
        reversalOf: { ...reversed, amount: { amountMinor: "2500", currency: "EUR" } },
      }).success,
    ).toBe(false);
    expect(
      LedgerEntrySchema.safeParse({
        ...entry,
        id: ID(2),
        amount: usd("-50"),
        reversalOf: { ...reversed, amount: usd("100") },
      }).success,
    ).toBe(false);
  });

  it("lists each entry once on a page", () => {
    expect(LedgerPageSchema.safeParse({ items: [entry, entry], nextCursor: null, refreshedAt: AT }).success).toBe(
      false,
    );
  });
});

describe("PayoutSchema", () => {
  const payout = {
    id: ID(5),
    periodStart: "2026-11-01",
    periodEnd: "2026-11-30",
    amount: usd("12000"),
    status: "paid",
    scheduledOn: "2026-12-05",
    paidOn: "2026-12-05",
    reference: "PAY-0001",
    failure: null,
  };

  it("accepts each status with its own dates", () => {
    expect(PayoutSchema.safeParse(payout).success).toBe(true);
    expect(PayoutSchema.safeParse({ ...payout, status: "scheduled", paidOn: null, reference: null }).success).toBe(
      true,
    );
    expect(
      PayoutSchema.safeParse({ ...payout, status: "preparing", scheduledOn: null, paidOn: null, reference: null })
        .success,
    ).toBe(true);
    expect(
      PayoutSchema.safeParse({
        ...payout,
        status: "failed",
        scheduledOn: null,
        paidOn: null,
        reference: null,
        failure: "bank_rejected",
      }).success,
    ).toBe(true);
  });

  it("refuses dates or reasons the status rules out", () => {
    expect(PayoutSchema.safeParse({ ...payout, paidOn: null }).success).toBe(false);
    expect(PayoutSchema.safeParse({ ...payout, reference: null }).success).toBe(false);
    expect(
      PayoutSchema.safeParse({ ...payout, status: "scheduled", scheduledOn: null, paidOn: null, reference: null })
        .success,
    ).toBe(false);
    expect(
      PayoutSchema.safeParse({ ...payout, status: "failed", scheduledOn: null, paidOn: null, reference: null }).success,
    ).toBe(false);
    expect(PayoutSchema.safeParse({ ...payout, periodStart: "2026-12-01" }).success).toBe(false);
  });
});

describe("MyTermsResponseSchema", () => {
  const policy = {
    id: ID(7),
    kind: "payout_policy",
    name: "Sample payout policy",
    version: 2,
    effectiveFrom: "2026-10-01",
    effectiveTo: null,
    approvedAt: "2026-09-20T10:00:00Z",
    minimum: usd("10000"),
    cadence: "monthly",
    refundHoldDays: 60,
  };

  it("accepts approved versions that have started", () => {
    expect(MyTermsResponseSchema.safeParse({ versions: [policy], refreshedAt: AT }).success).toBe(true);
  });

  it("refuses a version that has not started or was approved later", () => {
    expect(
      MyTermsResponseSchema.safeParse({ versions: [{ ...policy, effectiveFrom: "2027-01-01" }], refreshedAt: AT })
        .success,
    ).toBe(false);
    expect(
      MyTermsResponseSchema.safeParse({
        versions: [{ ...policy, approvedAt: "2026-12-13T00:00:00Z" }],
        refreshedAt: AT,
      }).success,
    ).toBe(false);
  });

  it("refuses a commission schedule without rates or with a negative rate", () => {
    const commission = {
      id: ID(8),
      kind: "commission",
      name: "Sample schedule",
      version: 1,
      effectiveFrom: "2026-10-01",
      effectiveTo: null,
      approvedAt: "2026-09-20T10:00:00Z",
    };
    expect(MyTermsResponseSchema.safeParse({ versions: [{ ...commission, rates: [] }], refreshedAt: AT }).success).toBe(
      false,
    );
    expect(
      MyTermsResponseSchema.safeParse({
        versions: [{ ...commission, rates: [{ id: "r", label: "Sample", bps: -1 }] }],
        refreshedAt: AT,
      }).success,
    ).toBe(false);
    expect(
      MyTermsResponseSchema.safeParse({
        versions: [{ ...commission, rates: [{ id: "r", label: "Sample", bps: 1_000 }] }],
        refreshedAt: AT,
      }).success,
    ).toBe(true);
  });
});
