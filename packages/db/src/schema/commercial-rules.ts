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
import { currentOrg, currentUser, melpStaff } from "./types.js";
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
    // A rule set names a kind and a scope, no values: the API resolves rules inside partner transactions.
    pgPolicy("rule_set_app_reads", { for: "select", to: melpApp, using: sql`true` }),
    pgPolicy("rule_set_staff_writes", { for: "insert", to: melpApp, withCheck: melpStaff }),
  ],
).enableRLS();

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
    // Drafts and proposals never reach a partner transaction: only approved (and withdrawn) versions.
    pgPolicy("rule_version_app_reads_approved", {
      for: "select",
      to: melpApp,
      using: sql`${t.status} IN ('approved', 'withdrawn')`,
    }),
    pgPolicy("rule_version_staff_all", { for: "all", to: melpApp, using: melpStaff, withCheck: melpStaff }),
  ],
).enableRLS();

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
    pgPolicy("rule_approval_staff_all", { for: "all", to: melpApp, using: melpStaff, withCheck: melpStaff }),
  ],
).enableRLS();

/**
 * An audited correction (ARCHITECTURE.md §7.5): applying an approved rule
 * version to a record whose terms were already locked, here a deal's
 * protection. One staff member proposes it with a reason; a different one
 * applies or rejects it. The values before and after are kept.
 */
export const ruleCorrection = pgTable(
  "rule_correction",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    /** The record corrected: a deal_protection row. */
    targetType: text("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    /** The approved version whose terms the record should have. */
    ruleVersionId: uuid("rule_version_id")
      .notNull()
      .references(() => ruleVersion.id),
    reasonCode: text("reason_code").notNull(),
    status: text("status").notNull().default("proposed"),
    proposedBy: uuid("proposed_by").notNull(),
    decidedBy: uuid("decided_by"),
    /** The record's terms before and after, set when the correction is applied. */
    before: jsonb("before"),
    after: jsonb("after"),
    proposedAt: timestamp("proposed_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [
    check("rule_correction_target_type", sql`${t.targetType} IN ('deal_protection')`),
    check("rule_correction_reason_code", sql`${t.reasonCode} ~ '^[a-z][a-z0-9_]*$'`),
    check("rule_correction_status", sql`${t.status} IN ('proposed', 'applied', 'rejected')`),
    check("rule_correction_second_person", sql`${t.decidedBy} IS NULL OR ${t.decidedBy} <> ${t.proposedBy}`),
    check(
      "rule_correction_decided",
      sql`(${t.status} = 'proposed') = (${t.decidedBy} IS NULL AND ${t.decidedAt} IS NULL)
        AND (${t.status} = 'applied') = (${t.before} IS NOT NULL AND ${t.after} IS NOT NULL)`,
    ),
    pgPolicy("rule_correction_staff_all", { for: "all", to: melpApp, using: melpStaff, withCheck: melpStaff }),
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
