import {
  ChartColumn,
  CircleHelp,
  Kanban,
  LayoutGrid,
  Mail,
  MessageSquare,
  MessageSquareHeart,
  Package,
  Plug,
  Settings,
  ShoppingCart,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";

export type View =
  | "dashboard"
  | "orders"
  | "products"
  | "customers"
  | "feedback"
  | "messages"
  | "email"
  | "analytics"
  | "automations"
  | "integrations"
  | "workspace"
  | "settings"
  | "help";
export type FullView = Exclude<View, "dashboard" | "orders" | "settings">;

export interface NavItem {
  id: View;
  label: string;
  icon: LucideIcon;
  full?: boolean;
}
/** Labels and icons as the template names them. */
export const PAGES: Record<View, NavItem> = {
  dashboard: { id: "dashboard", label: "Dashboard", icon: LayoutGrid },
  orders: { id: "orders", label: "Orders", icon: ShoppingCart },
  products: { id: "products", label: "Products", icon: Package, full: true },
  customers: { id: "customers", label: "Customers", icon: Users, full: true },
  feedback: { id: "feedback", label: "Feedback", icon: MessageSquareHeart, full: true },
  messages: { id: "messages", label: "Messages", icon: MessageSquare, full: true },
  email: { id: "email", label: "Email", icon: Mail, full: true },
  analytics: { id: "analytics", label: "Analytics", icon: ChartColumn, full: true },
  automations: { id: "automations", label: "Automations", icon: Zap, full: true },
  integrations: { id: "integrations", label: "Integrations", icon: Plug, full: true },
  workspace: { id: "workspace", label: "Workspace", icon: Kanban, full: true },
  settings: { id: "settings", label: "Settings", icon: Settings },
  help: { id: "help", label: "Help center", icon: CircleHelp, full: true },
};
export const isFull = (v: View): v is FullView => PAGES[v].full === true;
export const TITLES: Record<View, string> = Object.fromEntries(
  Object.values(PAGES).map((p) => [p.id, p.label]),
) as Record<View, string>;

/** The seven tabs across the top, in the template's order. */
export type TabId = "dashboard" | "orders" | "products" | "customers" | "messages" | "analytics" | "automations";
export const TABS: TabId[] = ["dashboard", "orders", "products", "customers", "messages", "analytics", "automations"];
/** Three tabs hold a group of pages: the tab stays lit for each, and a glass row of them opens by the title. */
export const SUBS: Partial<Record<TabId, { id: View; label: string }[]>> = {
  customers: [
    { id: "customers", label: "Customers" },
    { id: "feedback", label: "Feedback" },
  ],
  messages: [
    { id: "messages", label: "Inbox" },
    { id: "email", label: "Email" },
  ],
  automations: [
    { id: "automations", label: "Automations" },
    { id: "integrations", label: "Integrations" },
  ],
};
export const GROUP_OF: Partial<Record<View, TabId>> = {
  feedback: "customers",
  email: "messages",
  integrations: "automations",
};
export const tabOf = (v: View): TabId | null => GROUP_OF[v] ?? (TABS.includes(v as TabId) ? (v as TabId) : null);
/** Tabs shown before the More menu while the top bar is narrower than 1440px. */
export const TABS_NARROW = 4;

/** The phone's More sheet: the template's two navs, grouped pages indented under their tab. */
export const PHONE_MORE: { id: string; label: string; items: { id: View; sub?: boolean }[] }[] = [
  {
    id: "primary",
    label: "Pages",
    items: [
      { id: "products" },
      { id: "customers" },
      { id: "feedback", sub: true },
      { id: "messages" },
      { id: "email", sub: true },
      { id: "analytics" },
      { id: "automations" },
      { id: "integrations", sub: true },
    ],
  },
  { id: "tools", label: "Workspace and tools", items: [{ id: "workspace" }, { id: "settings" }, { id: "help" }] },
];
