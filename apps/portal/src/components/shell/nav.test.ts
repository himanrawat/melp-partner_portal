import { describe, expect, it } from "vitest";
import { navFor } from "./nav";

describe("navFor", () => {
  it("gives each role its own pages, Home first", () => {
    expect(navFor("partner_admin")).toEqual(["home", "deals", "earnings", "brand", "team"]);
    expect(navFor("partner_sales")).toEqual(["home", "deals"]);
    expect(navFor("partner_finance")).toEqual(["home", "earnings"]);
    expect(navFor("partner_marketing")).toEqual(["home", "brand"]);
  });

  it("shows Team only to partner admins", () => {
    for (const role of ["partner_sales", "partner_finance", "partner_marketing"] as const) {
      expect(navFor(role)).not.toContain("team");
    }
  });

  it("hides the optional Team preview when its flag is off", () => {
    expect(navFor("partner_admin", { teamPreviewEnabled: false })).toEqual(["home", "deals", "earnings", "brand"]);
    expect(navFor("partner_admin", { teamPreviewEnabled: true })).toContain("team");
  });
});
