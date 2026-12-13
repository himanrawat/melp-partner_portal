import { describe, expect, it } from "vitest";
import { BusinessCalendarV1Schema, CreateRuleSetSchema, DealPolicyV1Schema } from "./commercial-rules.js";

// Test fixtures only: not Melp's terms.
const policy = { responseBusinessDays: 3, protectionDays: 10, extensionDays: 5, maxExtensions: 1 };

describe("rule content", () => {
  it("accepts a complete deal policy and refuses unknown or missing fields", () => {
    expect(DealPolicyV1Schema.safeParse(policy).success).toBe(true);
    expect(DealPolicyV1Schema.safeParse({ ...policy, extra: 1 }).success).toBe(false);
    expect(DealPolicyV1Schema.safeParse({ ...policy, protectionDays: 0 }).success).toBe(false);
  });

  it("needs a real time zone and each weekend day and holiday once", () => {
    const calendar = { timeZone: "Asia/Kolkata", weekendDays: [0, 6], holidays: ["2030-01-26"] };
    expect(BusinessCalendarV1Schema.safeParse(calendar).success).toBe(true);
    expect(BusinessCalendarV1Schema.safeParse({ ...calendar, timeZone: "Mars/Olympus" }).success).toBe(false);
    expect(BusinessCalendarV1Schema.safeParse({ ...calendar, weekendDays: [6, 6] }).success).toBe(false);
    expect(BusinessCalendarV1Schema.safeParse({ ...calendar, holidays: ["2030-02-30"] }).success).toBe(false);
  });

  it("names a scope by its level: program, a track, or an organization id", () => {
    expect(
      CreateRuleSetSchema.safeParse({ kind: "deal_policy", scopeLevel: "program", scopeKey: "program" }).success,
    ).toBe(true);
    expect(
      CreateRuleSetSchema.safeParse({ kind: "deal_policy", scopeLevel: "track", scopeKey: "nowhere" }).success,
    ).toBe(false);
    expect(CreateRuleSetSchema.safeParse({ kind: "deal_policy", scopeLevel: "partner", scopeKey: "x" }).success).toBe(
      false,
    );
  });
});
