/**
 * `pnpm --filter @melp/db migrate`: applies pending migrations to the database
 * in DATABASE_MIGRATION_URL (the owner role's URL, never the app's).
 * Optional MIGRATION_LOCK_TIMEOUT (default "5min") bounds the wait for another
 * deploy's migration lock.
 */
import { runMigrations } from "../migrate.js";

const url = process.env.DATABASE_MIGRATION_URL;
if (!url) {
  console.error("DATABASE_MIGRATION_URL is not set. It must point at the schema owner role, not melp_app.");
  process.exit(1);
}

try {
  const lockTimeout = process.env.MIGRATION_LOCK_TIMEOUT;
  await runMigrations(url, lockTimeout ? { lockTimeout } : {});
  console.log("Migrations applied.");
} catch (error) {
  // Print the database's message: migrations run by operators, not end users.
  console.error("Migration failed:", error instanceof Error ? error.message : error);
  process.exit(1);
}
