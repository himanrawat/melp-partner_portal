import { describe, expect, it } from "vitest";
import { HomeSummarySchema, TierCriterionSchema } from "./home.js";

const AT = "2026-12-11T09:00:00Z";
const usd = (amountMinor: string) => ({ amountMinor, currency: "USD" });

const figures = {
  openDeals: { value: 4, previous: 3, trend: [1, 2, 3, 4] },
  pipeline: { value: usd("1250000"), previous: usd("990000"), trend: [0.4, 0.7, 1] },
  eligible: { value: usd("184000"), held: usd("52000") },
  winRate: { value: 0.5, previous: 0.4, trend: [0.3, 0.5] },
  dealMix: {
    stages: [
      { stage: "won", count: 2 },
      { stage: "with_melp", count: 3 },
    ],
    previousTotal: 4,
  },
};
const months = [...Array.from({ length: 11 }, () => usd("1000")), null];

const summary = {
  figures: { "30d": figures, "90d": figures, "12m": figures },
  earnings: {
    years: [{ year: 2026, months, paid: usd("11000") }],
    eligible: usd("184000"),
    held: usd("52000"),
    nextPayoutOn: "2027-01-01",
  },
  tier: {
    current: "Registered",
    next: "Select",
    progress: 0.6,
    previousProgress: 0.55,
    reviewOn: "2027-06-30",
    criteria: [{ id: "won_deals", current: 3, target: 5 }],
  },
  refreshedAt: AT,
};

describe("HomeSummarySchema", () => {
  it("accepts a partner's summary", () => {
    expect(HomeSummarySchema.safeParse(summary).success).toBe(true);
  });

  it("accepts a program without tiers", () => {
    expect(HomeSummarySchema.safeParse({ ...summary, tier: null }).success).toBe(true);
  });

  it("needs figures for every range", () => {
    expect(HomeSummarySchema.safeParse({ ...summary, figures: { "30d": figures } }).success).toBe(false);
  });

  it("refuses a share above one", () => {
    const bad = { ...figures, winRate: { value: 1.2, previous: 0.4, trend: [] } };
    expect(HomeSummarySchema.safeParse({ ...summary, figures: { ...summary.figures, "30d": bad } }).success).toBe(
      false,
    );
  });

  it("charts whole years: twelve months each", () => {
    const earnings = { ...summary.earnings, years: [{ year: 2026, months: months.slice(1), paid: usd("1") }] };
    expect(HomeSummarySchema.safeParse({ ...summary, earnings }).success).toBe(false);
  });
});

describe("TierCriterionSchema", () => {
  it("keeps revenue as money and counts as integers", () => {
    expect(TierCriterionSchema.safeParse({ id: "revenue", current: usd("100"), target: usd("500") }).success).toBe(
      true,
    );
    expect(TierCriterionSchema.safeParse({ id: "revenue", current: 1, target: 5 }).success).toBe(false);
  });
});
