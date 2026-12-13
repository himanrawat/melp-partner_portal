import type pg from "pg";
import {
  assertBaselineSafety,
  inspectLogin,
  LEDGER_TABLES,
  missingTable,
  UnsafeDatabaseLoginError,
} from "../database/login-inspection.js";

const REQUIREMENT =
  "The worker's relay login may read and update only the outbox's relay columns: no partner data, no payloads, no money (locally: melp_worker).";

/** The only tables melp_worker may touch. */
const OUTBOX_TABLES = ["outbox_event", "outbox_receipt", "outbox_consumer_block"];

const RELAY_COLUMNS = [
  "status",
  "published_at",
  "attempts",
  "last_error_type",
  "next_attempt_at",
  "claimed_until",
  "claim_token",
  "receipts_complete_at",
  "next_receipt_check_at",
];
/**
 * Every column privilege the relay and repair may hold, mirroring migrations
 * 0004 and 0006. Anything beyond this refuses startup; a missing grant would
 * fail at runtime instead.
 */
const ALLOWED: Record<string, Record<string, readonly string[]>> = {
  outbox_event: { SELECT: ["id", "topic", "schema_version", "occurred_at", ...RELAY_COLUMNS], UPDATE: RELAY_COLUMNS },
  outbox_receipt: { SELECT: ["event_id", "consumer"] },
  outbox_consumer_block: { SELECT: ["event_id", "consumer", "error_type", "blocked_at"] },
};

/**
 * Refuses to start unless the login has exactly the relay's capabilities
 * (ADR 0006): the shared baseline, no role memberships at all (even a
 * non-inherited one can allow SET ROLE), no access to any other table in the
 * public schema, and on the outbox tables exactly the allowlisted column
 * privileges. Checks capabilities, not the name.
 */
export async function assertWorkerLogin(pool: pg.Pool): Promise<void> {
  const missing = await missingTable(pool, [...LEDGER_TABLES, ...OUTBOX_TABLES.map((t) => `public.${t}`)]);
  if (missing) {
    throw new UnsafeDatabaseLoginError(
      "unknown",
      `cannot be checked: the database is not migrated (missing ${missing})`,
      REQUIREMENT,
    );
  }
  const facts = await inspectLogin(pool);
  assertBaselineSafety(facts, REQUIREMENT);

  const membership = await pool.query<{ role: string }>(
    `SELECT r.rolname AS role FROM pg_roles r
      WHERE r.rolname <> session_user AND pg_has_role(session_user, r.oid, 'MEMBER')
      ORDER BY 1 LIMIT 1`,
  );
  if (membership.rows[0]) {
    throw new UnsafeDatabaseLoginError(
      facts.login,
      `belongs to role "${membership.rows[0].role}"; the relay login must belong to none`,
      REQUIREMENT,
    );
  }

  const reach = await pool.query<{ table: string; privilege: string }>(
    `SELECT c.relname AS "table", p.privilege
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
      CROSS JOIN unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES']) AS p(privilege)
      WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f')
        AND (has_table_privilege(current_user, c.oid, p.privilege)
             OR (p.privilege IN ('SELECT', 'INSERT', 'UPDATE', 'REFERENCES')
                 AND has_any_column_privilege(current_user, c.oid, p.privilege)))
        AND NOT (c.relname = ANY($1::text[]) AND p.privilege IN ('SELECT', 'UPDATE'))
      ORDER BY 1, 2
      LIMIT 1`,
    [OUTBOX_TABLES],
  );
  const outside = reach.rows[0];
  if (outside)
    throw new UnsafeDatabaseLoginError(facts.login, `has ${outside.privilege} on ${outside.table}`, REQUIREMENT);

  // On the outbox tables, compare SELECT/INSERT/UPDATE/REFERENCES column by column.
  const columns = await pool.query<{ table: string; column: string; privilege: string }>(
    `SELECT c.table_name AS "table", c.column_name AS "column", p.privilege
       FROM information_schema.columns c
      CROSS JOIN unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) AS p(privilege)
      WHERE c.table_schema = 'public' AND c.table_name = ANY($1::text[])
        AND has_column_privilege(current_user, format('public.%I', c.table_name), c.column_name, p.privilege)
      ORDER BY 1, 2, 3`,
    [OUTBOX_TABLES],
  );
  const extra = columns.rows.find((r) => !(ALLOWED[r.table]?.[r.privilege] ?? []).includes(r.column));
  if (extra) {
    throw new UnsafeDatabaseLoginError(
      facts.login,
      `has ${extra.privilege} on ${extra.table}.${extra.column}`,
      REQUIREMENT,
    );
  }
}
