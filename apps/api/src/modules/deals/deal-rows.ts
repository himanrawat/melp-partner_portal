import type { ActivityEvent, DealDetail, DealKind, DealReason, DealStatus, DealSummary } from "@melp/contracts";
import { sql, type SQL } from "drizzle-orm";
import type { Tx } from "../../platform/database/database.js";

/** Text of a timestamptz in ISO 8601, so it never depends on the driver's date parsing. */
const at = (column: SQL) => sql`to_json(${column}) #>> '{}'`;

/**
 * One deal or referral with everything the list and the detail show, as a
 * row of the union below. An accepted deal whose protection has ended shows
 * as expired.
 */
export interface DealRow {
  readonly kind: DealKind;
  readonly id: string;
  readonly organization_id: string;
  readonly status: DealStatus;
  readonly company: string;
  readonly website: string | null;
  readonly country: string;
  readonly contact_name: string;
  readonly contact_email: string;
  readonly contact_title: string | null;
  readonly title: string | null;
  readonly description: string | null;
  readonly seats: number | null;
  readonly expected_close_on: string | null;
  readonly notes: string | null;
  readonly created_by: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly review_due_at: string | null;
  readonly favorite: boolean;
  readonly protection_state: "active" | "released" | null;
  readonly protection_starts_at: string | null;
  readonly protection_ends_at: string | null;
  readonly extension_days: number | null;
  readonly extensions_allowed: number | null;
  readonly extensions_used: number | null;
  readonly workspace_state: "creating" | "ready" | "failed" | null;
  readonly workspace_url: string | null;
  readonly decision_reason: DealReason | null;
  readonly decision_note: string | null;
  readonly decided_at: string | null;
  readonly [column: string]: unknown;
}

export type SummaryRow = DealRow;

/** Deal registrations, with the caller's favorite, protection, workspace and Melp's latest decision. */
export const DEAL_ROWS = (userId: string) => sql`
  SELECT 'deal'::text AS kind, d.id, d.organization_id,
         CASE WHEN d.status = 'accepted' AND p.ends_at <= now() THEN 'expired' ELSE d.status END AS status,
         d.customer_name AS company, d.customer_website AS website, d.customer_country AS country,
         d.contact_name, d.contact_email, d.contact_title, d.title, d.description, d.seats,
         d.expected_close_on::text AS expected_close_on, d.notes, d.created_by,
         ${at(sql`d.created_at`)} AS created_at, ${at(sql`d.updated_at`)} AS updated_at,
         ${at(sql`d.review_due_at`)} AS review_due_at, (f.id IS NOT NULL) AS favorite,
         p.state AS protection_state, ${at(sql`p.starts_at`)} AS protection_starts_at,
         ${at(sql`p.ends_at`)} AS protection_ends_at, p.extension_days, p.extensions_allowed, p.extensions_used,
         w.state AS workspace_state, w.url AS workspace_url,
         dd.reason AS decision_reason, dd.note AS decision_note, ${at(sql`dd.decided_at`)} AS decided_at
    FROM deal_registration d
    LEFT JOIN deal_protection p ON p.deal_registration_id = d.id
    LEFT JOIN workspace_link w ON w.deal_registration_id = d.id
    LEFT JOIN deal_favorite f ON f.deal_registration_id = d.id AND f.user_id = ${userId}
    LEFT JOIN LATERAL (SELECT x.reason, x.note, x.decided_at FROM deal_decision x
                        WHERE x.deal_registration_id = d.id ORDER BY x.decided_at DESC, x.id LIMIT 1) dd ON true`;

/** Referrals in the same shape: no opportunity, review target, protection or workspace. */
export const REFERRAL_ROWS = (userId: string) => sql`
  SELECT 'referral'::text AS kind, r.id, r.organization_id, r.status,
         r.customer_name AS company, r.customer_website AS website, r.customer_country AS country,
         r.contact_name, r.contact_email, r.contact_title, NULL::text AS title, NULL::text AS description,
         NULL::integer AS seats, NULL::text AS expected_close_on, r.notes, r.created_by,
         ${at(sql`r.created_at`)} AS created_at, ${at(sql`r.updated_at`)} AS updated_at,
         NULL::text AS review_due_at, (f.id IS NOT NULL) AS favorite,
         NULL::text AS protection_state, NULL::text AS protection_starts_at, NULL::text AS protection_ends_at,
         NULL::integer AS extension_days, NULL::integer AS extensions_allowed, NULL::integer AS extensions_used,
         NULL::text AS workspace_state, NULL::text AS workspace_url,
         dd.reason AS decision_reason, dd.note AS decision_note, ${at(sql`dd.decided_at`)} AS decided_at
    FROM referral r
    LEFT JOIN deal_favorite f ON f.referral_id = r.id AND f.user_id = ${userId}
    LEFT JOIN LATERAL (SELECT x.reason, x.note, x.decided_at FROM deal_decision x
                        WHERE x.referral_id = r.id ORDER BY x.decided_at DESC, x.id LIMIT 1) dd ON true`;

export interface ActivityRow {
  readonly id: string;
  readonly at: string;
  readonly actor_kind: "partner" | "melp" | "system";
  readonly actor_user_id: string | null;
  readonly event: ActivityEvent;
  readonly note: string | null;
  readonly [column: string]: unknown;
}

/** A record's activity, oldest first. */
export async function activityOf(tx: Tx, kind: DealKind, id: string): Promise<ActivityRow[]> {
  const column = kind === "deal" ? sql`deal_registration_id` : sql`referral_id`;
  const result = await tx.execute<ActivityRow>(sql`
    SELECT id, ${at(sql`occurred_at`)} AS at, actor_kind, actor_user_id, event, note
      FROM deal_activity WHERE ${column} = ${id} ORDER BY occurred_at, id`);
  return result.rows;
}

const iso = (value: string | null) => (value === null ? null : new Date(value).toISOString());

export function summaryOf(row: DealRow, names: ReadonlyMap<string, string>): DealSummary {
  return {
    id: row.id,
    kind: row.kind,
    direction: "outbound",
    favorite: row.favorite,
    company: row.company,
    title: row.title,
    status: row.status,
    protectionEndsAt: iso(row.protection_ends_at),
    owner: names.get(row.created_by) ?? null,
    updatedAt: iso(row.updated_at)!,
  };
}

type ReviewState = DealDetail["review"]["state"];

/** Where Melp's review stands, from the record's status. */
function reviewState(status: DealStatus): ReviewState {
  switch (status) {
    case "submitted":
    case "info_requested":
      return "waiting";
    case "in_review":
      return "in_review";
    case "rejected":
      return "rejected";
    case "conflict":
      return "conflict";
    default:
      return "accepted";
  }
}

function protectionOf(row: DealRow) {
  if (row.protection_state === null || row.protection_starts_at === null || row.protection_ends_at === null) {
    return { state: "not_started" as const, startedAt: null, endsAt: null, extension: null };
  }
  const ended = row.protection_state === "released" || new Date(row.protection_ends_at).getTime() <= Date.now();
  return {
    state: ended ? ("expired" as const) : ("active" as const),
    startedAt: iso(row.protection_starts_at),
    endsAt: iso(row.protection_ends_at),
    extension: {
      days: row.extension_days!,
      allowed: row.extensions_allowed!,
      used: row.extensions_used!,
      state: "none" as const,
      reason: null,
    },
  };
}

/** The detail before contract validation; the caller parses it with DealDetailSchema. */
export function detailOf(row: DealRow, activity: readonly ActivityRow[], names: ReadonlyMap<string, string>) {
  const review = reviewState(row.status);
  const decided = review === "accepted" || review === "rejected" || review === "conflict";
  const refused = review === "rejected" || review === "conflict";
  const base = {
    ...summaryOf(row, names),
    customer: { company: row.company, website: row.website, country: row.country },
    contact: { name: row.contact_name, email: row.contact_email, title: row.contact_title },
    notes: row.notes,
    submittedBy: names.get(row.created_by) ?? null,
    submission: { state: row.status === "info_requested" ? "info_requested" : "received", at: iso(row.created_at) },
    review: {
      state: review,
      dueBy: iso(row.review_due_at),
      decidedAt: decided ? iso(row.decided_at) : null,
      reason: refused ? row.decision_reason : null,
      note: decided ? row.decision_note : null,
    },
    // Extensions, workspaces and answers to Melp's questions are not built yet (docs/PHASES.md B-4).
    actions: { extend: false, createWorkspace: false, addInfo: false },
    activity: activity.map((a) => ({
      id: a.id,
      at: iso(a.at),
      actor: { kind: a.actor_kind, name: a.actor_user_id ? (names.get(a.actor_user_id) ?? null) : null },
      event: a.event,
      note: a.note,
    })),
    refreshedAt: new Date().toISOString(),
  };
  if (row.kind === "referral") return base;
  return {
    ...base,
    opportunity: {
      title: row.title,
      description: row.description,
      seats: row.seats,
      expectedCloseOn: row.expected_close_on,
    },
    protection: protectionOf(row),
    workspace:
      row.workspace_state === null
        ? { state: "not_available", url: null }
        : { state: row.workspace_state, url: row.workspace_url },
  };
}
