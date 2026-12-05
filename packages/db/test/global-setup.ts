import pg from "pg";
import { ADMIN_URL, APP_PASSWORD, APP_ROLE, LEDGER_PASSWORD, LEDGER_ROLE } from "./harness.js";

/**
 * Roles are cluster-wide, so create the logins once, before the test files
 * (which run in parallel) create their own databases.
 */
export default async function setup(): Promise<void> {
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  try {
    for (const [role, password] of [
      [APP_ROLE, APP_PASSWORD],
      [LEDGER_ROLE, LEDGER_PASSWORD],
    ] as const) {
      await admin.query(`
        DO $$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${role}') THEN
            CREATE ROLE ${role} LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
          END IF;
        END $$;`);
      await admin.query(`ALTER ROLE ${role} PASSWORD '${password.replaceAll("'", "''")}'`);
    }
  } finally {
    await admin.end();
  }
}
