import type { MemberOrganization } from "@melp/contracts";

export type PageId = "home" | "deals" | "customers" | "quotes" | "earnings" | "enablement" | "brand" | "affiliates" | "team" | "support" | "settings";
export type PartnerRole = MemberOrganization["role"];

/** Route of each workspace page (locale prefix added by next-intl's Link). */
export const HREF: Record<PageId, `/${PageId}`> = {
  home: "/home",
  deals: "/deals",
  customers: "/customers",
  quotes: "/quotes",
  earnings: "/earnings",
  enablement: "/enablement",
  brand: "/brand",
  affiliates: "/affiliates",
  team: "/team",
  support: "/support",
  settings: "/settings",
};

const PAGES_BY_ROLE: Record<PartnerRole, PageId[]> = {
  partner_admin: ["home", "deals", "customers", "quotes", "earnings", "enablement", "brand", "affiliates", "team"],
  partner_sales: ["home", "deals", "customers", "quotes", "enablement"],
  partner_finance: ["home", "earnings", "enablement"],
  partner_marketing: ["home", "enablement", "brand", "affiliates"],
};

/**
 * The pages a role sees in the navigation. Presentation only: the API decides
 * what each role may do. Settings and Support are tools every role reaches
 * from the person menu, not dock pages.
 */
export function navFor(role: PartnerRole, options: { teamPreviewEnabled?: boolean } = {}): PageId[] {
  const pages = PAGES_BY_ROLE[role];
  return options.teamPreviewEnabled === false ? pages.filter((page) => page !== "team") : pages;
}

/**
 * Roles that take part in onboarding (ADR 0013): admins apply and accept the
 * agreement in the onboarding modal; admins and finance members send payout
 * details, which Home and Earnings remind them of until they are in.
 */
const ONBOARDING_ROLES: ReadonlySet<PartnerRole> = new Set(["partner_admin", "partner_finance"]);

export function hasOnboarding(role: PartnerRole): boolean {
  return ONBOARDING_ROLES.has(role);
}

/** The Settings tabs, in order; `preferences` holds language, look and sign out; `workspace` the company and its agreement. */
export const SETTINGS_TABS = ["profile", "preferences", "workspace"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

/** A link to one Settings tab. */
export function settingsHref(tab: SettingsTab) {
  return { pathname: HREF.settings, query: { tab } };
}

/** Where payout details are sent and their status shown: the Earnings page's payout card. */
export const PAYOUT_DETAILS_HREF = { pathname: HREF.earnings, hash: "payout-details" } as const;
