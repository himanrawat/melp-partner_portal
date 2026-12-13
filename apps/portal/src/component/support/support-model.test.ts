import { describe, expect, it } from "vitest";
import { SupportCasesResponseSchema, type SupportCase } from "@melp/contracts/draft";
import { EMPTY_DRAFT, hasDraft, toRequest, validate } from "./case-fields";
import { sample } from "./fixtures/support";
import { addCase, caseSteps, caseTotals } from "./support-model";

const NOW = new Date("2026-12-12T09:00:00Z");
const items = sample("sample", NOW).items;

describe("fixtures", () => {
  it("match the contract in every sample", () => {
    for (const id of ["sample", "no_cases", "cannot_create", "no_extras"] as const) {
      expect(SupportCasesResponseSchema.safeParse(sample(id, NOW)).success).toBe(true);
    }
  });
});

describe("caseTotals", () => {
  it("counts cases with Melp, waiting on the partner and done", () => {
    expect(caseTotals(items)).toEqual({ withMelp: 1, waiting: 1, done: 1 });
    expect(caseTotals([])).toEqual({ withMelp: 0, waiting: 0, done: 0 });
  });
});

describe("addCase", () => {
  it("puts a new case first, once", () => {
    const first = items[0] as SupportCase;
    const next = { ...first, id: "8b7a6c5d-4e3f-4a21-9c0b-000000000999" };
    expect(addCase(items, next).map((c) => c.id)).toEqual([next.id, ...items.map((c) => c.id)]);
    expect(addCase(items, first)).toHaveLength(items.length);
  });
});

describe("caseSteps", () => {
  it("gives the partner's turn when Melp is waiting on them", () => {
    expect(caseSteps("waiting_on_partner").map((s) => s.state)).toEqual(["done", "action", "waiting"]);
    expect(caseSteps("open").map((s) => s.state)).toEqual(["done", "current", "waiting"]);
    expect(caseSteps("closed").every((s) => s.state === "done")).toBe(true);
  });
});

describe("case fields", () => {
  it("flags blanks, an unchosen topic and an overlong subject", () => {
    expect(validate(EMPTY_DRAFT)).toEqual({ subject: "required", topic: "required", description: "required" });
    expect(validate({ subject: "x".repeat(121), topic: "other", description: "Text" })).toEqual({ subject: "tooLong" });
    expect(validate({ subject: "Sample", topic: "billing", description: "Text" })).toEqual({ topic: "required" });
  });

  it("builds a trimmed request only from a complete draft", () => {
    expect(toRequest(EMPTY_DRAFT)).toBeNull();
    expect(toRequest({ subject: " Sample ", topic: "earnings", description: " Text " })).toEqual({
      subject: "Sample",
      topic: "earnings",
      description: "Text",
    });
  });

  it("treats whitespace alone as no draft", () => {
    expect(hasDraft(EMPTY_DRAFT)).toBe(false);
    expect(hasDraft({ ...EMPTY_DRAFT, description: "  " })).toBe(false);
    expect(hasDraft({ ...EMPTY_DRAFT, topic: "other" })).toBe(true);
  });
});
