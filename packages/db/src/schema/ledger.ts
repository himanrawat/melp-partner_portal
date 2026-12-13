/**
 * Tables owned by the ledger module (ARCHITECTURE.md §8). Only melp_ledger
 * posts; melp_app reads its partner's rows through RLS. The balance check,
 * append-only triggers and grants live in migrations/0002_postlude.sql.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  foreignKey,
  index,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { melpApp, melpLedger } from "./roles.js";
import { organization } from "./tenancy.js";
import { currentOrg } from "./types.js";

export const ledgerAccount = pgTable(
  "ledger_account",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Null for Melp's own accounts; the partner's id for partner accounts. */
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
    /** The business event that caused this journal: one journal per event. */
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
    /** Signed integer minor units. */
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
  },
  (t) => [
    check("posting_amount_minor_check", sql`${t.amountMinor} <> 0`),
    // The posting's currency must be its account's currency.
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
