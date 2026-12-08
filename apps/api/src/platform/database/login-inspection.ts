import type pg from "pg";

/**
 * What a database login can do, inspected from the catalog at startup. The
 * API (melp_app) and the worker (melp_worker) each refuse to start unless
 * their login has only the capabilities ARCHITECTURE.md §6 allows; they share
 * this inspection and apply their own rules to it.
 */
export interface LoginFacts {
  readonly login: string;
  readonly sessionLogin: string;
  readonly superuser: boolean;
  readonly bypassrls: boolean;
  readonly ownedTables: number;
  readonly canWriteLedger: boolean;
  /** A role this login belongs to that is a superuser, bypasses RLS, owns tables or can write the ledger. */
  readonly unsafeMembership: string | undefined;
}

export class UnsafeDatabaseLoginError extends Error {
  constructor(login: string, reason: string, requirement: string) {
    super(`Refusing to start: database login "${login}" ${reason}. ${requirement}`);
    this.name = "UnsafeDatabaseLoginError";
  }
}

/** Ledger tables only melp_ledger may change (ARCHITECTURE.md §8). */
export const LEDGER_TABLES = ["public.posting", "public.journal_entry", "public.ledger_account"];

/**
 * SQL that is true when role `roleExpr` can change any ledger table: table-level
 * INSERT/UPDATE/DELETE/TRUNCATE (including privileges inherited through
 * memberships), or column-level INSERT/UPDATE, which the table check misses.
 */
const canWriteLedger = (roleExpr: string) => `EXISTS (
  SELECT 1 FROM unnest($1::text[]) AS t(name)
  WHERE has_table_privilege(${roleExpr}, t.name, 'INSERT, UPDATE, DELETE, TRUNCATE')
     OR has_any_column_privilege(${roleExpr}, t.name, 'INSERT, UPDATE'))`;

/** Returns the first missing table, or undefined when the database is migrated. */
export async function missingTable(pool: pg.Pool, tables: readonly string[]): Promise<string | undefined> {
  const missing = await pool.query<{ name: string }>(
    "SELECT t.name FROM unnest($1::text[]) AS t(name) WHERE to_regclass(t.name) IS NULL",
    [tables],
  );
  return missing.rows[0]?.name;
}

export async function inspectLogin(pool: pg.Pool): Promise<LoginFacts> {
  const self = await pool.query<Omit<LoginFacts, "unsafeMembership">>(
    `SELECT current_user AS login, session_user AS "sessionLogin",
            r.rolsuper AS superuser, r.rolbypassrls AS bypassrls,
            (SELECT count(*)::int FROM pg_tables WHERE tableowner = current_user) AS "ownedTables",
            ${canWriteLedger("current_user")} AS "canWriteLedger"
       FROM pg_roles r WHERE r.rolname = current_user`,
    [LEDGER_TABLES],
  );
  const facts = self.rows[0];
  if (!facts) throw new Error("the current database login could not be inspected");

  // Any role it belongs to, directly or indirectly, even without inheriting
  // its privileges: membership can allow SET ROLE.
  const unsafe = await pool.query<{ role: string }>(
    `SELECT r.rolname AS role
       FROM pg_roles r
      WHERE r.rolname <> session_user
        AND pg_has_role(session_user, r.oid, 'MEMBER')
        AND (r.rolsuper OR r.rolbypassrls
             OR EXISTS (SELECT 1 FROM pg_tables t WHERE t.tableowner = r.rolname)
             OR ${canWriteLedger("r.oid")})
      LIMIT 1`,
    [LEDGER_TABLES],
  );
  return { ...facts, unsafeMembership: unsafe.rows[0]?.role };
}

/**
 * The rules every service login shares: it is itself (no SET ROLE), not a
 * superuser, cannot bypass RLS, owns nothing, cannot write the ledger and
 * belongs to no role that could. Throws UnsafeDatabaseLoginError.
 */
export function assertBaselineSafety(facts: LoginFacts, requirement: string): void {
  const fail = (reason: string, login = facts.login) => {
    throw new UnsafeDatabaseLoginError(login, reason, requirement);
  };
  // An equality check only: it catches a session running as another role.
  if (facts.login !== facts.sessionLogin) fail(`is running as another role (${facts.login})`, facts.sessionLogin);
  if (facts.superuser) fail("is a superuser and bypasses row-level security");
  if (facts.bypassrls) fail("has BYPASSRLS");
  if (facts.ownedTables > 0) fail("owns tables, and owners can bypass row-level security");
  if (facts.canWriteLedger) fail("can change ledger tables");
  if (facts.unsafeMembership) fail(`belongs to role "${facts.unsafeMembership}", which is unsafe for this service`);
}
