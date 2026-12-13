/**
 * Tables owned by the notifications module: Action Center items (contracts
 * actions.ts). Outbox consumers write them under their own login,
 * melp_notify; partners read their organization's open items through the API.
 */
import { sql } from "drizzle-orm";
import { check, index, jsonb, pgPolicy, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { melpApp, melpNotify } from "./roles.js";
import { organization } from "./tenancy.js";
import { currentOrg, partnerMember } from "./types.js";

export const actionItem = pgTable(
  "action_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    /** ActionItem type, e.g. "deals.awaiting_decision". */
    type: text("type").notNull(),
    /** required, waiting or recommended (contracts ActionKind). */
    kind: text("kind").notNull(),
    /** ActionOwner, validated against the contract when it is read. */
    owner: jsonb("owner").notNull(),
    /** The type's typed parameters: identifiers and names, never text to show. */
    params: jsonb("params").notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }),
    /** After this time the item no longer applies (a protection that has ended). */
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    /** What the item is about, e.g. "deal:<id>": one open item of a type per subject. */
    subject: text("subject").notNull(),
    /** The outbox event that created it, for tracing. */
    sourceEventId: uuid("source_event_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [
    check("action_item_kind_values", sql`${t.kind} IN ('required', 'waiting', 'recommended')`),
    check("action_item_type_format", sql`${t.type} ~ '^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$'`),
    index("action_item_open").on(t.organizationId, t.createdAt),
    uniqueIndex("action_item_one_open_per_subject")
      .on(t.organizationId, t.type, t.subject)
      .where(sql`${t.resolvedAt} IS NULL`),
    pgPolicy("action_item_member_reads", {
      for: "select",
      to: melpApp,
      using: sql`${partnerMember} AND ${t.organizationId} = ${currentOrg}`,
    }),
    pgPolicy("action_item_notify_all", { for: "all", to: melpNotify, using: sql`true`, withCheck: sql`true` }),
  ],
).enableRLS();
