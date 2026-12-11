import type { MemberOrganization } from "@melp/contracts";

export type PageId = "home" | "onboarding" | "deals" | "customers" | "quotes" | "earnings" | "brand" | "team" | "settings";
export type PartnerRole = MemberOrganization["role"];

/** Route of each workspace page (locale prefix added by next-intl's Link). */
export const HREF: Record<PageId, `/${PageId}`> = {
  home: "/home",
  onboarding: "/onboarding",
  deals: "/deals",
  customers: "/customers",
  quotes: "/quotes",
  earnings: "/earnings",
  brand: "/brand",
  team: "/team",
  settings: "/settings",
};

const PAGES_BY_ROLE: Record<PartnerRole, PageId[]> = {
  partner_admin: ["home", "onboarding", "deals", "customers", "quotes", "earnings", "brand", "team"],
  partner_sales: ["home", "deals", "customers", "quotes"],
  partner_finance: ["home", "onboarding", "earnings"],
  partner_marketing: ["home", "brand"],
};

/**
 * The pages a role sees in the navigation. Presentation only: the API decides
 * what each role may do. Settings is a tool, always shown in the dock.
 */
export function navFor(role: PartnerRole, options: { teamPreviewEnabled?: boolean } = {}): PageId[] {
  const pages = PAGES_BY_ROLE[role];
  return options.teamPreviewEnabled === false ? pages.filter((page) => page !== "team") : pages;
}
