/**
 * Tables owned by the commercial-rules module (ARCHITECTURE.md §7).
 * The no-overlap exclusion constraint and the lifecycle trigger live in
 * migrations/0002_postlude.sql: Drizzle cannot declare them.
 */
import { sql } from "drizzle-orm";
import { check, integer, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { tstzrange } from "./types.js";

export const ruleSet = pgTable(
  "rule_set",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").notNull(),
    scopeLevel: text("scope_level").notNull(),
    scopeKey: text("scope_key").notNull(),
  },
  (t) => [
    unique().on(t.kind, t.scopeLevel, t.scopeKey),
    check("rule_set_scope_level_check", sql`${t.scopeLevel} IN ('program', 'track', 'tier', 'partner', 'deal')`),
  ],
);

export const ruleVersion = pgTable(
  "rule_version",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ruleSetId: uuid("rule_set_id")
      .notNull()
      .references(() => ruleSet.id),
    version: integer("version").notNull(),
    status: text("status").notNull(),
    /** Half-open [from, to). Set by approval; null until then. */
    effective: tstzrange("effective"),
    schemaVersion: integer("schema_version").notNull(),
    payload: jsonb("payload").notNull(),
    createdBy: uuid("created_by").notNull(),
    approvedBy: uuid("approved_by"),
    /** Set by the database at approval (clock_timestamp()), never by the caller. */
    approvedAt: timestamp("approved_at", { withTimezone: true }),
  },
  (t) => [
    unique().on(t.ruleSetId, t.version),
    check(
      "rule_version_status_check",
      sql`${t.status} IN ('draft', 'in_review', 'approved', 'rejected', 'withdrawn')`,
    ),
    check("approver_is_not_author", sql`${t.approvedBy} IS NULL OR ${t.approvedBy} <> ${t.createdBy}`),
    check(
      "approved_is_complete",
      sql`${t.status} NOT IN ('approved', 'withdrawn') OR (${t.approvedBy} IS NOT NULL AND ${t.approvedAt} IS NOT NULL AND ${t.effective} IS NOT NULL)`,
    ),
    check(
      "effective_is_half_open",
      sql`${t.effective} IS NULL OR (lower_inc(${t.effective}) AND NOT upper_inc(${t.effective}) AND NOT lower_inf(${t.effective}))`,
    ),
    check("no_backdating", sql`${t.status} <> 'approved' OR lower(${t.effective}) >= ${t.approvedAt}`),
  ],
);
