import { describe, expect, it } from "vitest";
import { HREF, hasOnboarding, navFor, settingsTabsFor } from "./nav";

describe("navFor", () => {
  it("gives each role its own pages, Home first", () => {
    expect(navFor("partner_admin")).toEqual(["home", "deals", "customers", "quotes", "earnings", "enablement", "brand", "affiliates", "team"]);
    expect(navFor("partner_sales")).toEqual(["home", "deals", "customers", "quotes", "enablement"]);
    expect(navFor("partner_finance")).toEqual(["home", "earnings", "enablement"]);
    expect(navFor("partner_marketing")).toEqual(["home", "enablement", "brand", "affiliates"]);
  });

  it("shows Team only to partner admins", () => {
    for (const role of ["partner_sales", "partner_finance", "partner_marketing"] as const) {
      expect(navFor(role)).not.toContain("team");
    }
  });

  it("keeps onboarding in Settings for admins, who apply and sign, and finance, who verifies tax and bank", () => {
    expect(hasOnboarding("partner_admin")).toBe(true);
    expect(hasOnboarding("partner_finance")).toBe(true);
    expect(settingsTabsFor("partner_admin")).toEqual(["profile", "preferences", "workspace", "setup"]);
    expect(settingsTabsFor("partner_sales")).toEqual(["profile", "preferences", "workspace"]);
    expect(settingsTabsFor("partner_marketing")).not.toContain("setup");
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

  it("shows Enablement to every role: each member takes their own assigned training", () => {
    for (const role of ["partner_admin", "partner_sales", "partner_finance", "partner_marketing"] as const) {
      expect(navFor(role)).toContain("enablement");
    }
  });

  it("shows Affiliate links to admins and marketing, who promote Melp; the API decides whether the track is eligible", () => {
    expect(navFor("partner_admin")).toContain("affiliates");
    expect(navFor("partner_marketing")).toContain("affiliates");
    expect(navFor("partner_sales")).not.toContain("affiliates");
    expect(navFor("partner_finance")).not.toContain("affiliates");
  });

  it("keeps Support out of the dock: like Settings, every role reaches it from the person menu", () => {
    for (const role of ["partner_admin", "partner_sales", "partner_finance", "partner_marketing"] as const) {
      expect(navFor(role)).not.toContain("support");
    }
    expect(HREF.support).toBe("/support");
  });

  it("hides the optional Team preview when its flag is off", () => {
    expect(navFor("partner_admin", { teamPreviewEnabled: false })).toEqual(["home", "deals", "customers", "quotes", "earnings", "enablement", "brand", "affiliates"]);
    expect(navFor("partner_admin", { teamPreviewEnabled: true })).toContain("team");
  });
});
