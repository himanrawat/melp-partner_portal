import type { MemberOrganization } from "@melp/contracts";

export type PageId =
  | "home"
  | "deals"
  | "customers"
  | "quotes"
  | "earnings"
  | "enablement"
  | "brand"
  | "affiliates"
  | "team"
  | "support"
  | "settings";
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
 * Pages grouped under one top-level tab, as in Corbel's grouped tabs: the tab
 * is named after the group's first page the role sees, and the group's pages
 * show as sub-tabs beside the page title (sectionTabs, Corbel PageHead).
 */
const NAV_GROUPS: readonly (readonly PageId[])[] = [
  ["deals", "customers", "quotes"],
  ["brand", "affiliates"],
];

/** Pages reached from the person menu rather than the tab bar. */
const MENU_PAGES: ReadonlySet<PageId> = new Set(["team"]);

/** Most top-level tabs any role sees; more crowd the top bar and the phone's bottom bar. */
export const MAX_NAV_TABS = 7;

/** A top-level navigation tab: the page it opens and every page it stands for. */
export type NavTab = Readonly<{ id: PageId; pages: readonly PageId[] }>;

/** The role's pages as top-level tabs: grouped pages fold into one tab, menu pages leave. */
export function navTabsFor(pages: readonly PageId[]): NavTab[] {
  const tabs: NavTab[] = [];
  for (const page of pages) {
    if (MENU_PAGES.has(page) || tabs.some((tab) => tab.pages.includes(page))) continue;
    const group = NAV_GROUPS.find((g) => g.includes(page));
    tabs.push({ id: page, pages: group ? group.filter((p) => pages.includes(p)) : [page] });
  }
  return tabs;
}

/** The tab a page belongs to, if it has one. */
export function tabOf(tabs: readonly NavTab[], page: PageId | null): NavTab | undefined {
  return page === null ? undefined : tabs.find((tab) => tab.pages.includes(page));
}

/**
 * Corbel PageHead's glass row of sub-pages for a page whose tab groups
 * several pages (NAV_GROUPS), e.g. Deals with Customers and Quotes. Empty
 * when the role sees only one page of the group.
 */
export function sectionTabs(
  role: PartnerRole,
  current: PageId,
  label: (id: PageId) => string,
  sectionLabel: (section: string) => string,
): { subs?: { id: PageId; label: string; href: string }[]; subValue?: PageId; subLabel?: string } {
  const tab = tabOf(navTabsFor(navFor(role)), current);
  if (!tab || tab.pages.length < 2) return {};
  return {
    subs: tab.pages.map((id) => ({ id, label: label(id), href: HREF[id] })),
    subValue: current,
    subLabel: sectionLabel(label(tab.id)),
  };
}

/**
 * Roles that take part in onboarding (ADR 0013): admins apply and accept the
 * agreement in the onboarding modal; admins and finance members send payout
 * details, which Home reminds them of until they are in (the form is on Settings → Payouts).
 */
const ONBOARDING_ROLES: ReadonlySet<PartnerRole> = new Set(["partner_admin", "partner_finance"]);

export function hasOnboarding(role: PartnerRole): boolean {
  return ONBOARDING_ROLES.has(role);
}

/**
 * The Settings tabs, in order; `preferences` holds language, look and sign
 * out; `workspace` the company and its agreement; `payout` the payout details
 * (ADR 0013), only for roles that manage them (settingsTabsFor).
 */
export const SETTINGS_TABS = ["profile", "preferences", "workspace", "payout"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

/** The Settings tabs this role sees. */
export function settingsTabsFor(role: PartnerRole): readonly SettingsTab[] {
  return hasOnboarding(role) ? SETTINGS_TABS : SETTINGS_TABS.filter((tab) => tab !== "payout");
}

/** A link to one Settings tab. */
export function settingsHref(tab: SettingsTab) {
  return { pathname: HREF.settings, query: { tab } };
}

/** Where payout details are sent and their status shown: the Payouts tab of Settings. */
export const PAYOUT_DETAILS_HREF = {
  pathname: HREF.settings,
  query: { tab: "payout" },
  hash: "payout-details",
} as const;
