import { describe, expect, it } from "vitest";
import { ActionsResponseSchema } from "@melp/contracts/draft";
import { sampleActions } from "../fixtures/actions";
import { orderActions } from "./order";

const now = new Date("2026-12-10T10:00:00Z");
const { items } = sampleActions(now);
const types = (role: Parameters<typeof orderActions>[1]) => orderActions(items, role).map((a) => a.type);

describe("Action Center fixtures", () => {
  it("match the draft GET /actions schema", () => {
    expect(() => ActionsResponseSchema.parse(sampleActions(now))).not.toThrow();
  });
});

describe("orderActions", () => {
  it("puts work that needs the partner first, then work with Melp, then suggestions", () => {
    const kinds = orderActions(items, "partner_admin").map((a) => a.kind);
    expect(kinds).toEqual(["required", "required", "required", "waiting", "recommended"]);
  });

  it("puts each role's own modules first within a kind", () => {
    expect(types("partner_sales")[0]).toBe("deals.protection_expiring");
    expect(types("partner_finance")[0]).toBe("earnings.tax_form_renewal");
    expect(types("partner_admin")[0]).toBe("earnings.tax_form_renewal");
  });

  it("orders by nearest deadline when the role has no preference, undated last", () => {
    // marketing has no required item in its own modules: deadline decides
    expect(types("partner_marketing").slice(0, 3)).toEqual([
      "deals.protection_expiring", // due in 4 days
      "earnings.tax_form_renewal", // due in 9 days
      "onboarding.verification_needed", // no deadline
    ]);
  });

  it("is stable and does not mutate its input", () => {
    const before = items.map((a) => a.id);
    expect(orderActions(items, "partner_sales")).toEqual(orderActions([...items].reverse(), "partner_sales"));
    expect(items.map((a) => a.id)).toEqual(before);
  });
});
