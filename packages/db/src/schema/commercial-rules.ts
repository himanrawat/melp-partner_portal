/**
 * Tables owned by the commercial-rules module (ARCHITECTURE.md §7).
 * The no-overlap exclusion constraint and the lifecycle trigger live in
 * migrations/0002_postlude.sql: Drizzle cannot declare them.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { melpApp } from "./roles.js";
import { organization } from "./tenancy.js";
import { currentOrg, currentUser } from "./types.js";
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
    check("rule_version_status_check", sql`${t.status} IN ('draft', 'in_review', 'approved', 'rejected', 'withdrawn')`),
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

/** Decision history is separate from the current state on rule_version. Staff writes are added with staff auth. */
export const ruleApproval = pgTable(
  "rule_approval",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ruleVersionId: uuid("rule_version_id")
      .notNull()
      .references(() => ruleVersion.id),
    approverId: uuid("approver_id").notNull(),
    decision: text("decision").notNull(),
    reasonCode: text("reason_code").notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("rule_approval_decision_check", sql`${t.decision} IN ('approved', 'rejected', 'withdrawn')`),
    check("rule_approval_reason_code_check", sql`${t.reasonCode} ~ '^[a-z][a-z0-9_]*$'`),
  ],
).enableRLS();

/** Immutable evidence of one resolved calculation. No commercial values are seeded here. */
export const calculation = pgTable(
  "calculation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    sourceEvent: text("source_event").notNull().unique(),
    lockEvent: text("lock_event").notNull(),
    lockedAt: timestamp("locked_at", { withTimezone: true }).notNull(),
    inputs: jsonb("inputs").notNull(),
    steps: jsonb("steps").notNull(),
    resultMinor: bigint("result_minor", { mode: "bigint" }).notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    createdBy: uuid("created_by").notNull(),
  },
  (t) => [
    check("calculation_currency_check", sql`${t.currency} ~ '^[A-Z]{3}$'`),
    pgPolicy("calculation_partner_reads_own", {
      for: "select",
      to: melpApp,
      using: sql`${t.organizationId} = ${currentOrg}`,
    }),
    pgPolicy("calculation_partner_inserts_own", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${t.organizationId} = ${currentOrg} AND ${t.createdBy} = ${currentUser}`,
    }),
  ],
).enableRLS();

/** The complete set of rule versions a calculation used, with each role named. */
export const calculationRule = pgTable(
  "calculation_rule",
  {
    calculationId: uuid("calculation_id")
      .notNull()
      .references(() => calculation.id),
    ruleVersionId: uuid("rule_version_id")
      .notNull()
      .references(() => ruleVersion.id),
    role: text("role").notNull(),
  },
  (t) => [
    unique().on(t.calculationId, t.ruleVersionId, t.role),
    pgPolicy("calculation_rule_partner_reads_own", {
      for: "select",
      to: melpApp,
      using: sql`EXISTS (SELECT 1 FROM calculation c WHERE c.id = ${t.calculationId} AND c.organization_id = ${currentOrg})`,
    }),
    pgPolicy("calculation_rule_partner_inserts_own", {
      for: "insert",
      to: melpApp,
      withCheck: sql`EXISTS (SELECT 1 FROM calculation c WHERE c.id = ${t.calculationId} AND c.organization_id = ${currentOrg})`,
    }),
  ],
).enableRLS();
