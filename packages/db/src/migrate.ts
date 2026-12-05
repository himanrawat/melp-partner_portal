import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

/** packages/db/migrations, from both src/ and the compiled dist/. */
export const MIGRATIONS_FOLDER = fileURLToPath(new URL("../migrations", import.meta.url));

/** Advisory lock key held while migrating. 1296387152 is "MELP" as a 32-bit integer. */
export const MIGRATION_LOCK = { classId: 1296387152, objectId: 1 } as const;

/**
 * Applies every pending migration, in order, in one transaction, holding an
 * advisory lock so concurrent deploy tasks cannot race.
 *
 * Connect as the schema owner (the migration role), never as melp_app or
 * melp_ledger. In production the owner needs BYPASSRLS for the ledger balance
 * trigger (ADR 0004); it must not be a superuser.
 */
export interface MigrationOptions {
  /**
   * How long to wait for another deploy's migration lock before failing, as a
   * PostgreSQL interval ("5min", "30s"). Bounded so a stuck session cannot
   * stall a deploy forever; long enough to wait behind a normal migration.
   */
  readonly lockTimeout?: string;
}

export async function runMigrations(
  ownerConnectionString: string,
  { lockTimeout = "5min" }: MigrationOptions = {},
): Promise<void> {
  // One session for everything: Drizzle reads the applied-migrations journal
  // (and creates its schema) BEFORE opening its transaction, so two deploy
  // tasks running at once would both try the same migrations. A session-level
  // advisory lock makes the second wait, then find nothing pending. The lock
  // ends with the session.
  const client = new pg.Client({ connectionString: ownerConnectionString });
  await client.connect();
  try {
    // SET cannot take a bind parameter; set_config can. Reset after acquiring,
    // so the migrations themselves run with the server's default.
    await client.query("SELECT set_config('lock_timeout', $1, false)", [lockTimeout]);
    await client.query("SELECT pg_advisory_lock($1, $2)", [MIGRATION_LOCK.classId, MIGRATION_LOCK.objectId]);
    await client.query("RESET lock_timeout");
    await migrate(drizzle(client), { migrationsFolder: MIGRATIONS_FOLDER });
  } finally {
    await client.end();
  }
}

/** Default export matches the SchemaApplier the acceptance-test harness loads. */
export default runMigrations;
