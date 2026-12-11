import { describe, expect, it } from "vitest";
import { navFor } from "./nav";

describe("navFor", () => {
  it("gives each role its own pages, Home first", () => {
    expect(navFor("partner_admin")).toEqual(["home", "onboarding", "deals", "customers", "quotes", "earnings", "brand", "team"]);
    expect(navFor("partner_sales")).toEqual(["home", "deals", "customers", "quotes"]);
    expect(navFor("partner_finance")).toEqual(["home", "onboarding", "earnings"]);
    expect(navFor("partner_marketing")).toEqual(["home", "brand"]);
  });

  it("shows Team only to partner admins", () => {
    for (const role of ["partner_sales", "partner_finance", "partner_marketing"] as const) {
      expect(navFor(role)).not.toContain("team");
    }
  });

  it("shows onboarding to admins, who apply and sign, and finance, who verifies tax and bank", () => {
    expect(navFor("partner_sales")).not.toContain("onboarding");
    expect(navFor("partner_marketing")).not.toContain("onboarding");
  });

  it("shows read-only Customers to admins and sales reps; the API decides whether the account is in the pilot", () => {
    expect(navFor("partner_admin")).toContain("customers");
    expect(navFor("partner_sales")).toContain("customers");
    expect(navFor("partner_finance")).not.toContain("customers");
    expect(navFor("partner_marketing")).not.toContain("customers");
  });

  it("shows Quotes to admins and sales reps, who request them; the API decides whether the account may", () => {
    expect(navFor("partner_admin")).toContain("quotes");
    expect(navFor("partner_sales")).toContain("quotes");
    expect(navFor("partner_finance")).not.toContain("quotes");
    expect(navFor("partner_marketing")).not.toContain("quotes");
  });

  it("hides the optional Team preview when its flag is off", () => {
    expect(navFor("partner_admin", { teamPreviewEnabled: false })).toEqual(["home", "onboarding", "deals", "customers", "quotes", "earnings", "brand"]);
    expect(navFor("partner_admin", { teamPreviewEnabled: true })).toContain("team");
  });
});
