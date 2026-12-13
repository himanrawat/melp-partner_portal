import type { Activity, DealDetail, DealListResponse, Protection } from "@melp/contracts/draft";

/*
 * Development preview only (deals-dev-preview.tsx); never imported by a
 * production page. Fictional companies on `.example` domains. The policy
 * values below (extension length, how many) stand in for what the API
 * resolves from the deal policy; they are samples, not published terms.
 */

export type SampleId = "pipeline" | "empty" | "referrer";

const SAMPLE_EXTENSION_DAYS = 30;
const SAMPLE_EXTENSIONS_ALLOWED = 1;
const DAY = 86_400_000;

const iso = (now: Date, days: number) => new Date(now.getTime() + days * DAY).toISOString();
const uuid = (n: number) => `5e2c7a90-1b3d-4f5e-8a6c-${String(n).padStart(12, "0")}`;

function protection(
  now: Date,
  state: Protection["state"],
  startDays: number | null,
  endDays: number | null,
  extension: Partial<Protection["extension"]> = {},
): Protection {
  return {
    state,
    startedAt: startDays === null ? null : iso(now, startDays),
    endsAt: endDays === null ? null : iso(now, endDays),
    extension: {
      days: SAMPLE_EXTENSION_DAYS,
      allowed: SAMPLE_EXTENSIONS_ALLOWED,
      used: 0,
      state: "none",
      reason: null,
      ...extension,
    },
  };
}

/** A just-registered deal's protection: not started, with the sample policy's extension. */
export function newProtection(): Protection {
  return {
    state: "not_started",
    startedAt: null,
    endsAt: null,
    extension: {
      days: SAMPLE_EXTENSION_DAYS,
      allowed: SAMPLE_EXTENSIONS_ALLOWED,
      used: 0,
      state: "none",
      reason: null,
    },
  };
}

function activity(
  now: Date,
  n: number,
  days: number,
  event: Activity["event"],
  actor: Activity["actor"],
  note: string | null = null,
): Activity {
  return { id: uuid(900 + n), at: iso(now, days), actor, event, note };
}

const PARTNER = (name: string): Activity["actor"] => ({ kind: "partner", name });
const MELP: Activity["actor"] = { kind: "melp", name: "Melp partner team" };

export function sampleDeals(now: Date, owner: string): readonly DealDetail[] {
  const contact = (name: string, domain: string) => ({
    name,
    email: `${name.split(" ")[0]?.toLowerCase() ?? "contact"}@${domain}`,
    title: null,
  });
  const base = (n: number, company: string, domain: string) => ({
    id: uuid(n),
    favorite: false,
    company,
    owner,
    submittedBy: owner,
    notes: null,
    refreshedAt: now.toISOString(),
    customer: { company, website: `https://${domain}`, country: "europe" as const },
    contact: contact("Robin Vale", domain),
  });
  return [
    {
      ...base(1, "Quillfield Logistics", "quillfield.example"),
      kind: "deal",
      direction: "outbound",
      favorite: true,
      title: "Warehouse team messaging",
      status: "accepted",
      protectionEndsAt: iso(now, 41),
      updatedAt: iso(now, -2),
      submission: { state: "received", at: iso(now, -51) },
      review: { state: "accepted", dueBy: iso(now, -49), decidedAt: iso(now, -49), reason: null, note: null },
      actions: { extend: true, createWorkspace: false, addInfo: false },
      opportunity: {
        title: "Warehouse team messaging",
        description: "Replace shift-handover email with team channels across three sites.",
        seats: 240,
        expectedCloseOn: iso(now, 30).slice(0, 10),
      },
      protection: protection(now, "active", -49, 41),
      workspace: { state: "ready", url: "https://workspace.example/quillfield" },
      activity: [
        activity(now, 3, -2, "workspace_created", PARTNER(owner)),
        activity(now, 2, -49, "accepted", MELP),
        activity(now, 1, -51, "submitted", PARTNER(owner)),
      ],
    },
    {
      ...base(2, "Harlow & Finch Studio", "harlowfinch.example"),
      kind: "deal",
      direction: "outbound",
      title: "Studio-wide rollout",
      status: "accepted",
      protectionEndsAt: iso(now, 88),
      updatedAt: iso(now, -1),
      submission: { state: "received", at: iso(now, -4) },
      review: { state: "accepted", dueBy: iso(now, -2), decidedAt: iso(now, -1), reason: null, note: null },
      actions: { extend: false, createWorkspace: true, addInfo: false },
      opportunity: {
        title: "Studio-wide rollout",
        description: "Design studio moving client chat into shared workspaces.",
        seats: 35,
        expectedCloseOn: null,
      },
      protection: protection(now, "active", -1, 88),
      workspace: { state: "available", url: null },
      activity: [],
    },
    {
      ...base(3, "Brightmoor Clinics", "brightmoor.example"),
      kind: "deal",
      direction: "outbound",
      title: "Clinic staff pilot",
      status: "in_review",
      protectionEndsAt: null,
      updatedAt: iso(now, -1),
      submission: { state: "received", at: iso(now, -1) },
      review: { state: "in_review", dueBy: iso(now, 1), decidedAt: null, reason: null, note: null },
      actions: { extend: false, createWorkspace: false, addInfo: false },
      opportunity: {
        title: "Clinic staff pilot",
        description: "Pilot for two clinics before a regional decision.",
        seats: null,
        expectedCloseOn: null,
      },
      protection: protection(now, "not_started", null, null),
      workspace: { state: "not_available", url: null },
      activity: [activity(now, 4, -1, "submitted", PARTNER(owner))],
    },
    {
      ...base(4, "Corvane Systems", "corvane.example"),
      kind: "deal",
      direction: "outbound",
      title: "Engineering chat migration",
      status: "conflict",
      protectionEndsAt: null,
      updatedAt: iso(now, -3),
      submission: { state: "received", at: iso(now, -6) },
      review: {
        state: "conflict",
        dueBy: null,
        decidedAt: iso(now, -3),
        reason: "other_partner_owns",
        note: "Another partner registered this customer last month. Contact your channel manager if you have an existing relationship.",
      },
      actions: { extend: false, createWorkspace: false, addInfo: false },
      opportunity: {
        title: "Engineering chat migration",
        description: "Move the engineering org off a legacy chat tool.",
        seats: 600,
        expectedCloseOn: null,
      },
      protection: protection(now, "not_started", null, null),
      workspace: { state: "not_available", url: null },
      activity: [activity(now, 6, -3, "conflict_found", MELP), activity(now, 5, -6, "submitted", PARTNER(owner))],
    },
    {
      ...base(5, "Oakhaven Retail", "oakhaven.example"),
      kind: "deal",
      direction: "outbound",
      title: "Store managers network",
      status: "accepted",
      protectionEndsAt: iso(now, 6),
      updatedAt: iso(now, -20),
      submission: { state: "received", at: iso(now, -116) },
      review: { state: "accepted", dueBy: iso(now, -114), decidedAt: iso(now, -114), reason: null, note: null },
      actions: { extend: false, createWorkspace: false, addInfo: false },
      opportunity: {
        title: "Store managers network",
        description: "Regional store managers' network.",
        seats: 80,
        expectedCloseOn: null,
      },
      protection: protection(now, "active", -114, 6, { used: 1, state: "granted" }),
      workspace: { state: "ready", url: "https://workspace.example/oakhaven" },
      activity: [
        activity(now, 8, -20, "extension_granted", MELP),
        activity(now, 7, -21, "extension_requested", PARTNER(owner)),
      ],
    },
    {
      ...base(6, "Pelican Ridge Schools", "pelicanridge.example"),
      kind: "referral",
      direction: "outbound",
      title: null,
      status: "submitted",
      protectionEndsAt: null,
      updatedAt: iso(now, 0),
      submission: { state: "received", at: iso(now, 0) },
      review: { state: "waiting", dueBy: iso(now, 2), decidedAt: null, reason: null, note: null },
      actions: { extend: false, createWorkspace: false, addInfo: false },
      activity: [],
    },
    {
      ...base(7, "Tamsin Ward Consulting", "tamsinward.example"),
      kind: "deal",
      direction: "inbound",
      title: "Assigned by Melp: consultancy seats",
      status: "info_requested",
      protectionEndsAt: null,
      updatedAt: iso(now, -1),
      submission: { state: "info_requested", at: iso(now, -2) },
      review: { state: "waiting", dueBy: null, decidedAt: null, reason: null, note: null },
      actions: { extend: false, createWorkspace: false, addInfo: true },
      opportunity: {
        title: "Assigned by Melp: consultancy seats",
        description: "Lead shared by Melp for follow-up.",
        seats: null,
        expectedCloseOn: null,
      },
      protection: protection(now, "not_started", null, null),
      workspace: { state: "not_available", url: null },
      activity: [activity(now, 9, -1, "info_requested", MELP, "Please add the customer's expected number of seats.")],
    },
  ];
}

export function sampleList(sample: SampleId, deals: readonly DealDetail[], now: Date): DealListResponse {
  const items =
    sample === "pipeline"
      ? deals.map(({ id, kind, direction, favorite, company, title, status, protectionEndsAt, owner, updatedAt }) => ({
          id,
          kind,
          direction,
          favorite,
          company,
          title,
          status,
          protectionEndsAt,
          owner,
          updatedAt,
        }))
      : [];
  const outbound = items.filter((d) => d.direction === "outbound");
  const referrer = sample === "referrer";
  return {
    items: outbound,
    counts: {
      outbound: outbound.length,
      inbound: items.length - outbound.length,
      favorites: items.filter((d) => d.favorite).length,
    },
    total: outbound.length,
    track: referrer ? "referral" : "reseller",
    eligibility: referrer
      ? { deal: { allowed: false, reason: "track" }, referral: { allowed: true } }
      : { deal: { allowed: true }, referral: { allowed: true } },
    refreshedAt: now.toISOString(),
  };
}
