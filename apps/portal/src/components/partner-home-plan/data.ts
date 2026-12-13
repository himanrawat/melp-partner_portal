/*
 * Placeholder figures for the Partner Home UI plan. Every company and person
 * is fictional; no commission or discount rates appear because those are
 * still proposals pending finance (docs/PRODUCT.md). Real values come from
 * GET /home, /actions, /deals and /earnings in Phase 1.
 */
import type { Member } from "../corbel/types";

export const PARTNER = {
  org: "Northwind Systems",
  motion: "Reseller",
  tier: "Enabled",
  user: "Priya Raman",
  firstName: "Priya",
  role: "Partner admin",
  today: "Thursday, 10 December 2026",
  refreshed: "Refreshed 2 minutes ago",
};

export const CHANNEL_MANAGER: Member & { title: string; reply: string } = {
  initials: "AM",
  name: "Arjun Mehta",
  hue: 206,
  title: "Your channel manager at Melp",
  reply: "Usually replies within a business day",
};

export type Range = "30d" | "90d" | "12m";
export const RANGES: { id: Range; label: string }[] = [
  { id: "30d", label: "30 days" },
  { id: "90d", label: "3 months" },
  { id: "12m", label: "12 months" },
];

/* ── with data ─────────────────────────────────────────────────────────── */

export const KPIS: Record<
  Range,
  {
    openDeals: number;
    openD: number;
    pipeline: number;
    pipeD: number;
    eligible: number;
    eligibleD: number;
    winRate: number;
    winD: number;
  }
> = {
  "30d": {
    openDeals: 12,
    openD: 0.2,
    pipeline: 164716,
    pipeD: 0.118,
    eligible: 6240,
    eligibleD: 0.082,
    winRate: 0.38,
    winD: 0.04,
  },
  "90d": {
    openDeals: 12,
    openD: 0.5,
    pipeline: 164716,
    pipeD: 0.264,
    eligible: 6240,
    eligibleD: 0.21,
    winRate: 0.34,
    winD: 0.02,
  },
  "12m": {
    openDeals: 12,
    openD: 1.4,
    pipeline: 164716,
    pipeD: 0.92,
    eligible: 6240,
    eligibleD: 0.6,
    winRate: 0.31,
    winD: -0.01,
  },
};
export const DEALS_TREND = [6, 9, 12];
export const WIN_EQ = [0.3, 0.42, 0.36, 0.5, 0.44, 0.58, 0.48, 0.62, 0.55, 0.7];

export type ActionKind = "required" | "recommended" | "waiting";
export interface Action {
  id: string;
  kind: ActionKind;
  title: string;
  body: string;
  due: string;
  cta: string;
  owner: string;
}
export const ACTIONS: Action[] = [
  {
    id: "a1",
    kind: "required",
    title: "Quayside Studios' protection ends in 9 days",
    body: "Log any customer activity before 14 Dec to unlock a one-time 30-day extension.",
    due: "Due 14 Dec",
    cta: "Log activity",
    owner: "You",
  },
  {
    id: "a2",
    kind: "required",
    title: "Renew your tax form by 19 December",
    body: "Payouts pause after that date until your W-8BEN-E is renewed.",
    due: "Due 19 Dec",
    cta: "Update tax form",
    owner: "Finance",
  },
  {
    id: "a3",
    kind: "waiting",
    title: "Harbourline Logistics is with Melp",
    body: "Arjun Mehta will accept it or return it with a reason by Tuesday, 15 December.",
    due: "Melp replies by 15 Dec",
    cta: "View deal",
    owner: "Melp",
  },
  {
    id: "a4",
    kind: "recommended",
    title: "Two teammates haven't finished sales training",
    body: "Trained sellers count toward Select. Each module takes about 10 minutes.",
    due: "Before 30 Jun review",
    cta: "Send reminder",
    owner: "You",
  },
];

export type Stage = "expiring" | "review" | "protected" | "won" | "returned";
export const STAGE_LABEL: Record<Stage, string> = {
  expiring: "Expiring",
  review: "With Melp",
  protected: "Protected",
  won: "Won",
  returned: "Returned",
};
export const STAGE_DOT: Record<Stage, string> = {
  expiring: "#D42F25",
  review: "#F5A524",
  protected: "#1F5FBF",
  won: "#176E45",
  returned: "#625d5d",
};

export type DealTab = "mine" | "shared" | "starred";
export interface Deal {
  id: string;
  customer: string;
  seats: number;
  stage: Stage;
  value: number;
  protection: { left: number; of: number } | null;
  protectionNote: string;
  next: string;
  tab: DealTab[];
  hue: number;
}
export const DEALS: Deal[] = [
  {
    id: "DR-0377",
    customer: "Quayside Studios",
    seats: 110,
    stage: "expiring",
    value: 18500,
    protection: { left: 9, of: 90 },
    protectionNote: "9 of 90 days left",
    next: "Log activity by 14 Dec",
    tab: ["mine", "starred"],
    hue: 12,
  },
  {
    id: "DR-0418",
    customer: "Harbourline Logistics",
    seats: 140,
    stage: "review",
    value: 24000,
    protection: null,
    protectionNote: "Starts on acceptance",
    next: "Melp replies by 15 Dec",
    tab: ["mine"],
    hue: 40,
  },
  {
    id: "DR-0402",
    customer: "Okoro Freight",
    seats: 186,
    stage: "protected",
    value: 31000,
    protection: { left: 62, of: 90 },
    protectionNote: "62 of 90 days left",
    next: "Proposal review, 11 Dec",
    tab: ["mine", "starred"],
    hue: 206,
  },
  {
    id: "DR-0409",
    customer: "Lumen & Pike Communications",
    seats: 412,
    stage: "won",
    value: 69216,
    protection: null,
    protectionNote: "Closed",
    next: "$4,120 held to 17 Jan",
    tab: ["mine"],
    hue: 162,
  },
  {
    id: "DR-0411",
    customer: "Meridian Schools Trust",
    seats: 130,
    stage: "protected",
    value: 22000,
    protection: { left: 71, of: 90 },
    protectionNote: "71 of 90 days left",
    next: "Pilot starts 15 Dec",
    tab: ["shared"],
    hue: 280,
  },
  {
    id: "DR-0395",
    customer: "Bellweather Clinics",
    seats: 64,
    stage: "returned",
    value: 9800,
    protection: null,
    protectionNote: "Not protected",
    next: "Existing Melp customer",
    tab: ["shared"],
    hue: 330,
  },
];

export const EARNINGS = {
  eligible: 6240,
  eligibleNote: "Pays 1 January, above the USD 100 minimum.",
  held: 2180,
  heldNote: "Clears 17 January, after each customer's 60-day refund window.",
  paidYear: 21900,
  months: ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  paid: [2900, 3650, 4100, 3880, 3950, 3420],
};

export const TIER = {
  from: "Enabled",
  to: "Select",
  review: "Review 30 Jun",
  progress: 77,
  criteria: [
    { label: "Net collected, last 12 months", value: "$38,400 of $50,000", share: 0.768, met: false },
    { label: "Paying customers", value: "7 of 10", share: 0.7, met: false },
    { label: "Customers active at 90 days", value: "86%, needs 80%", share: 1, met: true },
  ],
  note: "Select needs the revenue or the customer count, plus activation.",
};

export const ACTIVITY: { who: Member; text: string; ago: string }[] = [
  {
    who: { initials: "AM", name: "Arjun Mehta", hue: 206 },
    text: "accepted Okoro Freight. Protection runs to 9 Feb.",
    ago: "2 h ago",
  },
  {
    who: { initials: "JO", name: "Jonah Okafor", hue: 162 },
    text: "logged a demo with Meridian Schools Trust.",
    ago: "Yesterday",
  },
  {
    who: { initials: "PR", name: "Priya Raman", hue: 330 },
    text: "registered Harbourline Logistics.",
    ago: "2 days ago",
  },
  {
    who: { initials: "MF", name: "Melp finance", hue: 40 },
    text: "posted $1,180 for Lumen & Pike to held.",
    ago: "4 days ago",
  },
];

/* ── new partner (empty) ───────────────────────────────────────────────── */

export interface SetupStep {
  id: string;
  title: string;
  body: string;
  time: string;
  done: boolean;
  doneNote?: string;
  cta: string;
}
export const SETUP: SetupStep[] = [
  {
    id: "s1",
    title: "Sign the reseller agreement",
    body: "Your agreement sets the terms Melp pays against.",
    time: "Done",
    done: true,
    doneNote: "Signed by Priya Raman on 4 December.",
    cta: "View agreement",
  },
  {
    id: "s2",
    title: "Verify tax and bank details",
    body: "Needed before Melp can pay any commission or discount credit.",
    time: "About 5 minutes",
    done: false,
    cta: "Continue setup",
  },
  {
    id: "s3",
    title: "Complete sales training",
    body: "Four short modules on positioning Melp App, pricing and deal registration.",
    time: "About 40 minutes",
    done: false,
    cta: "Start training",
  },
  {
    id: "s4",
    title: "Register your first deal",
    body: "Protect an opportunity before you pitch it. Melp replies within 2 business days.",
    time: "About 3 minutes",
    done: false,
    cta: "Register a deal",
  },
];

export const TO_ENABLED = [
  { label: "2 people trained", body: "0 of 2 have finished sales training.", met: false },
  { label: "First qualified opportunity", body: "Register a deal and have Melp accept it.", met: false },
  { label: "Clean support record", body: "Kept by default unless an escalation is raised.", met: true },
];

export const LEARN = [
  "How deal registration and 90-day protection work",
  "When commissions and discounts are paid",
  "Download the partner brand kit and approved copy",
];
