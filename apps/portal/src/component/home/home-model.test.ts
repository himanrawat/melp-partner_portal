import { describe, expect, it } from "vitest";
import { sampleOnboarding } from "../onboarding/fixtures/onboarding";
import {
  criterionShare,
  homeStage,
  moneyFromUnits,
  niceMax,
  relativeChange,
  shares,
  stageShares,
  weakestCriterion,
} from "./home-model";

const NOW = new Date("2026-12-11T09:00:00Z");

describe("homeStage", () => {
  it("is established once the application is approved, whatever setup is left", () => {
    expect(homeStage("pending", sampleOnboarding("deferred", NOW))).toBe("established");
    expect(homeStage("pending", sampleOnboarding("done", NOW))).toBe("established");
    expect(homeStage("approved", sampleOnboarding("new", NOW))).toBe("joining");
    expect(homeStage("approved", sampleOnboarding("review", NOW))).toBe("joining");
  });

  it("is joining while the onboarding record is not known", () => {
    expect(homeStage("approved", null)).toBe("joining");
  });

  it("follows the account review for roles without onboarding", () => {
    expect(homeStage("approved", undefined)).toBe("established");
    expect(homeStage("pending", undefined)).toBe("joining");
  });
});

describe("relativeChange", () => {
  it("compares with the previous period", () => {
    expect(relativeChange(6, 4)).toBe(0.5);
    expect(relativeChange(3, 4)).toBe(-0.25);
  });

  it("has no change to show when there was nothing before", () => {
    expect(relativeChange(5, 0)).toBeNull();
  });
});

describe("shares", () => {
  it("sizes against the largest value", () => {
    expect(shares([1, 2, 4])).toEqual([0.25, 0.5, 1]);
    expect(shares([0, 0])).toEqual([0, 0]);
  });
});

describe("criterionShare", () => {
  it("caps at the threshold and reads money criteria as amounts", () => {
    expect(criterionShare({ id: "won_deals", current: 8, target: 5 })).toBe(1);
    expect(
      criterionShare({
        id: "revenue",
        current: { amountMinor: "250", currency: "USD" },
        target: { amountMinor: "1000", currency: "USD" },
      }),
    ).toBe(0.25);
  });
});

describe("weakestCriterion", () => {
  it("picks the criterion furthest from its threshold", () => {
    const won = { id: "won_deals", current: 4, target: 6 } as const;
    const people = { id: "certified_people", current: 1, target: 3 } as const;
    expect(weakestCriterion([won, people])).toBe(people);
    expect(weakestCriterion([])).toBeUndefined();
  });
});

describe("niceMax", () => {
  it("rounds up to a round axis top with headroom", () => {
    expect(niceMax(39_500)).toBe(50_000);
    expect(niceMax(352_000)).toBe(400_000);
    expect(niceMax(0)).toBe(1);
  });
});

describe("moneyFromUnits", () => {
  it("turns chart units back into whole minor units", () => {
    expect(moneyFromUnits(1234.6, "USD")).toEqual({ amountMinor: "1235", currency: "USD" });
  });
});

describe("stageShares", () => {
  it("shares the whole, or nothing when there are no deals", () => {
    expect(stageShares([1, 3])).toEqual([0.25, 0.75]);
    expect(stageShares([0, 0])).toEqual([0, 0]);
  });
});
