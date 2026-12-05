/**
 * Proves the hand-written objects are installed, not just that behaviour
 * happens to hold. Some guarantees would survive a missing object in other
 * tests: dropping FORCE ROW LEVEL SECURITY leaves non-owner RLS intact, and a
 * missing delete trigger is masked by the missing DELETE grant. ORMs do not
 * track these objects either (spikes/orm/README.md), so this file is their guard.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MIGRATIONS_FOLDER } from "../src/migrate.js";
import { createTestDatabase, type TestDatabase } from "../src/testing/index.js";

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase();
});

afterAll(async () => {
  await db?.drop();
});

// Skipped when an ORM spike substitutes its own migrations (DB_SCHEMA_APPLIER).
describe.skipIf(Boolean(process.env.DB_SCHEMA_APPLIER))("packages/db migrations", () => {
  it("applied every migration in the journal", async () => {
    const journal = JSON.parse(await readFile(join(MIGRATIONS_FOLDER, "meta", "_journal.json"), "utf8")) as {
      entries: Array<{ tag: string }>;
    };
    const applied = await db.owner.query<{ n: number }>("SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations");
    expect(journal.entries.length).toBeGreaterThan(0);
    expect(applied.rows[0]!.n).toBe(journal.entries.length);
  });
});

describe("hand-written schema objects", () => {
  it("forces row-level security on every partner-scoped table", async () => {
    const result = await db.owner.query<{ relname: string; forced: boolean }>(
      `SELECT c.relname, c.relforcerowsecurity AS forced
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname IN ('organization', 'deal_registration', 'ledger_account', 'journal_entry', 'posting')
        ORDER BY c.relname`,
    );
    expect(result.rows).toEqual([
      { relname: "deal_registration", forced: true },
      { relname: "journal_entry", forced: true },
      { relname: "ledger_account", forced: true },
      { relname: "organization", forced: true },
      { relname: "posting", forced: true },
    ]);
  });

  it("installs every guard trigger on the right table, enabled", async () => {
    const result = await db.owner.query<{ name: string; on: string; enabled: string }>(
      `SELECT t.tgname AS name, t.tgrelid::regclass::text AS on, t.tgenabled AS enabled
         FROM pg_trigger t
        WHERE NOT t.tgisinternal
          AND t.tgrelid::regclass::text IN ('rule_version', 'journal_entry', 'posting')
        ORDER BY t.tgname`,
    );
    // tgenabled 'O' = fires in the normal (origin) replication role.
    expect(result.rows).toEqual([
      { name: "journal_append_only", on: "journal_entry", enabled: "O" },
      { name: "journal_entry_must_balance", on: "journal_entry", enabled: "O" },
      { name: "journal_must_balance", on: "posting", enabled: "O" },
      { name: "posting_append_only", on: "posting", enabled: "O" },
      { name: "rule_version_guard", on: "rule_version", enabled: "O" },
      { name: "rule_version_no_delete", on: "rule_version", enabled: "O" },
    ]);
  });

  it("makes the ledger balance triggers deferred to commit", async () => {
    const result = await db.owner.query<{ name: string; deferrable: boolean; deferred: boolean }>(
      `SELECT t.tgname AS name, t.tgdeferrable AS deferrable, t.tginitdeferred AS deferred
         FROM pg_trigger t
        WHERE t.tgname IN ('journal_must_balance', 'journal_entry_must_balance')
        ORDER BY t.tgname`,
    );
    expect(result.rows).toEqual([
      { name: "journal_entry_must_balance", deferrable: true, deferred: true },
      { name: "journal_must_balance", deferrable: true, deferred: true },
    ]);
  });

  it("installs the no-overlap exclusion constraint, checked at commit", async () => {
    const result = await db.owner.query<{ name: string; deferrable: boolean; deferred: boolean }>(
      `SELECT conname AS name, condeferrable AS deferrable, condeferred AS deferred
         FROM pg_constraint
        WHERE contype = 'x' AND conrelid = 'public.rule_version'::regclass`,
    );
    expect(result.rows).toEqual([{ name: "no_overlapping_approved_versions", deferrable: true, deferred: true }]);
  });

  it("runs the balance check as SECURITY DEFINER with pg_temp last on its search path", async () => {
    const result = await db.owner.query<{ definer: boolean; config: string[] | null }>(
      `SELECT p.prosecdef AS definer, p.proconfig AS config
         FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'journal_must_balance'`,
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]!.definer).toBe(true);
    expect(result.rows[0]!.config).toContainEqual(expect.stringMatching(/^search_path=.*pg_temp$/));
  });
});
