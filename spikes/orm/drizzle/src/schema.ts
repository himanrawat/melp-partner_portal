/**
 * The reference schema (packages/db/reference/*.sql) expressed in Drizzle.
 *
 * Declared here, so drizzle-kit generates and diffs them: tables, columns,
 * defaults, primary/unique/foreign keys, CHECK constraints, ENABLE RLS and
 * policies. Drizzle cannot express FORCE RLS, exclusion constraints,
 * triggers, functions or grants; those live in hand-written migrations
 * (migrations/0000_prelude.sql and 0002_postlude.sql).
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  customType,
  foreignKey,
  index,
  integer,
  jsonb,
  pgPolicy,
  pgRole,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

/** Roles are created by infrastructure, not by migrations. */
export const melpApp = pgRole("melp_app").existing();
export const melpLedger = pgRole("melp_ledger").existing();

/** PostgreSQL tstzrange, kept as its text form ("[from,to)"). Drizzle has no range type. */
export const tstzrange = customType<{ data: string; driverData: string }>({
  dataType: () => "tstzrange",
});

const currentOrg = sql`app_current_org()`;

// ---------------------------------------------------------------- tenancy

export const organization = pgTable(
  "organization",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
  },
  (t) => [pgPolicy("organization_reads_self", { for: "select", using: sql`${t.id} = ${currentOrg}` })],
).enableRLS();

export const dealRegistration = pgTable(
  "deal_registration",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    customerName: text("customer_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    pgPolicy("tenant_isolation", {
      for: "all",
      using: sql`${t.organizationId} = ${currentOrg}`,
      withCheck: sql`${t.organizationId} = ${currentOrg}`,
    }),
  ],
).enableRLS();

// -------------------------------------------------------- commercial rules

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
    effective: tstzrange("effective"),
    schemaVersion: integer("schema_version").notNull(),
    payload: jsonb("payload").notNull(),
    createdBy: uuid("created_by").notNull(),
    approvedBy: uuid("approved_by"),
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

// ----------------------------------------------------------------- ledger

export const ledgerAccount = pgTable(
  "ledger_account",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").references(() => organization.id),
    currency: char("currency", { length: 3 }).notNull(),
    code: text("code").notNull(),
  },
  (t) => [
    unique().on(t.id, t.currency),
    check("ledger_account_currency_check", sql`${t.currency} ~ '^[A-Z]{3}$'`),
    pgPolicy("partner_reads_own_accounts", {
      for: "select",
      to: melpApp,
      using: sql`${t.organizationId} = ${currentOrg}`,
    }),
    pgPolicy("ledger_service_all_accounts", { for: "select", to: melpLedger, using: sql`true` }),
  ],
).enableRLS();

export const journalEntry = pgTable(
  "journal_entry",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceEvent: text("source_event").notNull().unique(),
    postedAt: timestamp("posted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    pgPolicy("partner_reads_own_journals", {
      for: "select",
      to: melpApp,
      using: sql`EXISTS (
        SELECT 1 FROM public.posting p JOIN public.ledger_account a ON a.id = p.account_id
        WHERE p.journal_entry_id = ${t.id} AND a.organization_id = ${currentOrg})`,
    }),
    pgPolicy("ledger_service_reads_journals", { for: "select", to: melpLedger, using: sql`true` }),
    pgPolicy("ledger_service_posts_journals", { for: "insert", to: melpLedger, withCheck: sql`true` }),
  ],
).enableRLS();

export const posting = pgTable(
  "posting",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    journalEntryId: uuid("journal_entry_id")
      .notNull()
      .references(() => journalEntry.id),
    accountId: uuid("account_id").notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
  },
  (t) => [
    check("posting_amount_minor_check", sql`${t.amountMinor} <> 0`),
    foreignKey({ columns: [t.accountId, t.currency], foreignColumns: [ledgerAccount.id, ledgerAccount.currency] }),
    index("posting_journal_idx").on(t.journalEntryId),
    pgPolicy("partner_reads_own_postings", {
      for: "select",
      to: melpApp,
      using: sql`EXISTS (
        SELECT 1 FROM public.ledger_account a
        WHERE a.id = ${t.accountId} AND a.organization_id = ${currentOrg})`,
    }),
    pgPolicy("ledger_service_reads_postings", { for: "select", to: melpLedger, using: sql`true` }),
    pgPolicy("ledger_service_posts", { for: "insert", to: melpLedger, withCheck: sql`true` }),
  ],
).enableRLS();
