import { randomUUID } from "node:crypto";
import pg from "pg";
import { runMigrations } from "../migrate.js";

/**
 * Creates a throwaway database, applies packages/db's migrations as the
 * owner, and returns pools connected as the non-owner logins.
 * The logins themselves are created once, in global-setup.ts.
 *
 * Exported as `@melp/db/testing` for integration tests anywhere in the repo.
 * Test-only: never import it from application code.
 */
export const ADMIN_URL = process.env.DATABASE_ADMIN_URL ?? "postgresql://melp:melp@localhost:5432/melp_partner_portal";
export const APP_ROLE = "melp_app";
export const APP_PASSWORD = process.env.DATABASE_APP_TEST_PASSWORD ?? "melp_app_test";
export const LEDGER_ROLE = "melp_ledger";
export const LEDGER_PASSWORD = process.env.DATABASE_LEDGER_TEST_PASSWORD ?? "melp_ledger_test";
export const WORKER_ROLE = "melp_worker";
export const WORKER_PASSWORD = process.env.DATABASE_WORKER_TEST_PASSWORD ?? "melp_worker_test";
export const AUTH_ROLE = "melp_auth";
export const AUTH_PASSWORD = process.env.DATABASE_AUTH_TEST_PASSWORD ?? "melp_auth_test";
export const NOTIFY_ROLE = "melp_notify";
export const NOTIFY_PASSWORD = process.env.DATABASE_NOTIFY_TEST_PASSWORD ?? "melp_notify_test";

/**
 * Builds the schema in a fresh database with packages/db's own migrations,
 * through the same runMigrations() the `migrate` command uses (ADR 0004, 0005).
 * DB_SCHEMA_APPLIER, the absolute path of a module whose default export
 * applies a schema, overrides it: the ORM spikes (spikes/orm) use it to run
 * these same tests against their own migrations.
 */
export type SchemaApplier = (ownerConnectionString: string) => Promise<void>;

async function applySchema(ownerUrl: string): Promise<void> {
  const applierPath = process.env.DB_SCHEMA_APPLIER;
  const applier: SchemaApplier = applierPath
    ? ((await import(applierPath)) as { default: SchemaApplier }).default
    : (url) => runMigrations(url);
  await applier(ownerUrl);
}

export interface TestDatabase {
  /** Connected as the schema owner (a superuser locally). Use only for fixtures. */
  owner: pg.Pool;
  /** Connected as melp_app, exactly like the API. */
  app: pg.Pool;
  /** Connected as melp_ledger, exactly like the worker's posting service. */
  ledger: pg.Pool;
  /** Connected as melp_worker, exactly like the worker's outbox relay. */
  worker: pg.Pool;
  /** Connected as melp_auth, exactly like the API's Better Auth pool. */
  auth: pg.Pool;
  /** Connected as melp_notify, exactly like the worker's notifications consumers. */
  notify: pg.Pool;
  /** Connection strings for code under test that must open its own pool. */
  urls: { owner: string; app: string; ledger: string; worker: string; auth: string; notify: string };
  drop(): Promise<void>;
}

function withDatabase(url: string, database: string, user?: string, password?: string): string {
  const u = new URL(url);
  u.pathname = `/${database}`;
  if (user) u.username = user;
  if (password) u.password = password;
  return u.toString();
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const name = `melp_test_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE ${name}`);
  } finally {
    await admin.end();
  }

  const owner = new pg.Pool({ connectionString: withDatabase(ADMIN_URL, name), max: 2 });
  await applySchema(withDatabase(ADMIN_URL, name));

  const urls = {
    owner: withDatabase(ADMIN_URL, name),
    app: withDatabase(ADMIN_URL, name, APP_ROLE, APP_PASSWORD),
    ledger: withDatabase(ADMIN_URL, name, LEDGER_ROLE, LEDGER_PASSWORD),
    worker: withDatabase(ADMIN_URL, name, WORKER_ROLE, WORKER_PASSWORD),
    auth: withDatabase(ADMIN_URL, name, AUTH_ROLE, AUTH_PASSWORD),
    notify: withDatabase(ADMIN_URL, name, NOTIFY_ROLE, NOTIFY_PASSWORD),
  };
  const app = new pg.Pool({ connectionString: urls.app, max: 4 });

  const ledger = new pg.Pool({ connectionString: urls.ledger, max: 4 });
  const worker = new pg.Pool({ connectionString: urls.worker, max: 4 });
  const auth = new pg.Pool({ connectionString: urls.auth, max: 4 });
  const notify = new pg.Pool({ connectionString: urls.notify, max: 4 });

  return {
    owner,
    app,
    ledger,
    worker,
    auth,
    notify,
    urls,
    async drop() {
      await app.end();
      await ledger.end();
      await worker.end();
      await auth.end();
      await notify.end();
      await owner.end();
      const cleanup = new pg.Client({ connectionString: ADMIN_URL });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await cleanup.end();
    },
  };
}

export interface TxContext {
  orgId?: string;
  userId?: string;
  actorKind?: string;
}

/**
 * Runs fn in one transaction with transaction-local settings, the way the
 * API does per request (ARCHITECTURE.md §5). Rolls back if fn throws.
 */
export async function inTransaction<T>(
  pool: pg.Pool,
  ctx: TxContext,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (ctx.orgId) await client.query("SELECT set_config('app.org_id', $1, true)", [ctx.orgId]);
    if (ctx.userId) await client.query("SELECT set_config('app.user_id', $1, true)", [ctx.userId]);
    if (ctx.actorKind) {
      await client.query("SELECT set_config('app.actor_kind', $1, true)", [ctx.actorKind]);
    }
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
