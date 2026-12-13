import type pg from "pg";
import {
  assertBaselineSafety,
  inspectLogin,
  LEDGER_TABLES,
  missingTable,
  UnsafeDatabaseLoginError,
} from "../database/login-inspection.js";

const REQUIREMENT =
  "Better Auth's login may reach only the identity tables auth_user, auth_session, identity_link and auth_verification (locally: melp_auth).";

/** The only tables melp_auth may touch (ADR 0008). */
export const IDENTITY_TABLES = ["auth_user", "auth_session", "identity_link", "auth_verification"] as const;

/**
 * Refuses to start unless Better Auth's login passes the shared baseline
 * (not a superuser, no BYPASSRLS, owns nothing, cannot write the ledger),
 * belongs to no other role, and has no privilege on any table outside the
 * identity tables. Checks capabilities, not the login's name.
 */
export async function assertAuthLogin(pool: pg.Pool): Promise<void> {
  const missing = await missingTable(pool, [...LEDGER_TABLES, ...IDENTITY_TABLES.map((t) => `public.${t}`)]);
  if (missing) {
    throw new UnsafeDatabaseLoginError(
      "unknown",
      `cannot be checked: the database is not migrated (missing ${missing})`,
      REQUIREMENT,
    );
  }
  const facts = await inspectLogin(pool);
  assertBaselineSafety(facts, REQUIREMENT);

  const memberships = await pool.query<{ role: string }>(
    `SELECT r.rolname AS role FROM pg_roles r
      WHERE r.rolname <> session_user AND pg_has_role(session_user, r.oid, 'MEMBER') LIMIT 1`,
  );
  if (memberships.rows[0]) {
    throw new UnsafeDatabaseLoginError(facts.login, `belongs to role "${memberships.rows[0].role}"`, REQUIREMENT);
  }

  const outside = await pool.query<{ name: string }>(
    `SELECT n.nspname || '.' || c.relname AS name
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg_toast%'
        AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
        AND NOT (n.nspname = 'public' AND c.relname = ANY($1::text[]))
        AND (has_table_privilege(c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
             OR has_any_column_privilege(c.oid, 'SELECT, INSERT, UPDATE, REFERENCES'))
      ORDER BY 1 LIMIT 1`,
    [IDENTITY_TABLES],
  );
  if (outside.rows[0]) {
    throw new UnsafeDatabaseLoginError(facts.login, `can access ${outside.rows[0].name}`, REQUIREMENT);
  }
}
