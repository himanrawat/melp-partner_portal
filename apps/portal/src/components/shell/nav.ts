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
 * Roles that take part in onboarding (docs/PHASES.md, UI-2): admins apply and
 * sign, finance sends tax and bank details. Onboarding is not a page of its
 * own: it lives in Settings, and Home shows its progress until it is done.
 */
const ONBOARDING_ROLES: ReadonlySet<PartnerRole> = new Set(["partner_admin", "partner_finance"]);

export function hasOnboarding(role: PartnerRole): boolean {
  return ONBOARDING_ROLES.has(role);
}

/** The Settings tabs, in order; `preferences` holds language, look and sign out; `setup` holds onboarding. */
export const SETTINGS_TABS = ["profile", "preferences", "workspace", "setup"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

export function settingsTabsFor(role: PartnerRole): readonly SettingsTab[] {
  return hasOnboarding(role) ? SETTINGS_TABS : SETTINGS_TABS.filter((tab) => tab !== "setup");
}

/** A link to one Settings tab, optionally to one onboarding step in it. */
export function settingsHref(tab: SettingsTab, step?: string) {
  const query: Record<string, string> = step === undefined ? { tab } : { tab, step };
  return { pathname: HREF.settings, query };
}
