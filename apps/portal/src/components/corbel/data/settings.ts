import { CorbelPalette } from "../types";

export type SetTab = "profile" | "store" | "notifications" | "team";
export const SET_TABS: { id: SetTab; label: string }[] = [
  { id: "profile", label: "Profile" },
  { id: "store", label: "Store" },
  { id: "notifications", label: "Notifications" },
  { id: "team", label: "Team" },
];
export type NotifyKey = "orders" | "stock" | "messages" | "weekly" | "marketing";
export const NOTIFY: { id: NotifyKey; label: string; desc: string }[] = [
  { id: "orders", label: "New orders", desc: "A ping for every order, online or in the shops." },
  { id: "stock", label: "Low stock", desc: "When a product falls below its reorder point." },
  { id: "messages", label: "Customer messages", desc: "New chats, emails and Instagram messages." },
  { id: "weekly", label: "Weekly report", desc: "Sales, top products and visits, every Monday at 8 AM." },
  { id: "marketing", label: "Product news", desc: "New Corbel features and tips, about once a month." },
];
export const ZONES: [string, string][] = [
  ["America/Los_Angeles", "Pacific time, Los Angeles"],
  ["America/Denver", "Mountain time, Denver"],
  ["America/Chicago", "Central time, Chicago"],
  ["America/New_York", "Eastern time, New York"],
  ["Europe/London", "United Kingdom, London"],
  ["Europe/Berlin", "Central Europe, Berlin"],
];
export const ROLES = ["Admin", "Store manager", "Marketing", "Fulfilment", "Support", "Viewer"];
/** The palettes on offer; each swatch shows its four tile colours. */
export const PALETTE_OPTS: { id: CorbelPalette; label: string; sw: string[] }[] = [
  { id: "mono", label: "Mono", sw: ["#121212", "#ffffff", "#e2e2de", "#a6a6a1"] },
  { id: "pastel", label: "Pastel", sw: ["#a9d2f1", "#a7e1ca", "#f1e08f", "#f6b4a3"] },
  { id: "ocean", label: "Ocean", sw: ["#173f5f", "#9fcbef", "#9fdce0", "#8fc6d6"] },
  { id: "sage", label: "Sage", sw: ["#234a3a", "#bfe0c4", "#ece2a8", "#e9c9a7"] },
];
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface Shop {
  street: string;
  city: string;
  hours: string;
}
export interface SetDraft {
  name: string;
  email: string;
  store: string;
  currency: string;
  timezone: string;
  notify: Record<NotifyKey, boolean>;
  shops: { main: Shop; harbor: Shop };
}
export interface Mate {
  name: string;
  email: string;
  role: string;
  hue: number;
  pending?: boolean;
}
