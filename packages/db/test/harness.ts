import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";

/**
 * Creates a throwaway database, applies the reference SQL as the owner,
 * and returns a pool connected as the non-owner application role.
 * The role itself is created once, in global-setup.ts.
 */
export const ADMIN_URL =
  process.env.DATABASE_ADMIN_URL ?? "postgresql://melp:melp@localhost:5432/melp_partner_portal";
export const APP_ROLE = "melp_app";
export const APP_PASSWORD = process.env.DATABASE_APP_TEST_PASSWORD ?? "melp_app_test";
export const LEDGER_ROLE = "melp_ledger";
export const LEDGER_PASSWORD = process.env.DATABASE_LEDGER_TEST_PASSWORD ?? "melp_ledger_test";
const REFERENCE_DIR = join(import.meta.dirname, "..", "reference");

/**
 * Builds the schema in a fresh database. By default it runs the reference
 * SQL. An ORM spike sets DB_SCHEMA_APPLIER to the absolute path of a module
 * whose default export applies that ORM's migrations instead, so the same
 * acceptance tests judge every candidate (ADR 0004).
 */
export type SchemaApplier = (ownerConnectionString: string) => Promise<void>;

async function applySchema(ownerUrl: string, owner: pg.Pool): Promise<void> {
  const applierPath = process.env.DB_SCHEMA_APPLIER;
  if (applierPath) {
    const applier = (await import(applierPath)) as { default: SchemaApplier };
    await applier.default(ownerUrl);
    return;
  }
  const files = (await readdir(REFERENCE_DIR)).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    await owner.query(await readFile(join(REFERENCE_DIR, file), "utf8"));
  }
}

export interface TestDatabase {
  /** Connected as the schema owner (a superuser locally). Use only for fixtures. */
  owner: pg.Pool;
  /** Connected as melp_app, exactly like the API. */
  app: pg.Pool;
  /** Connected as melp_ledger, exactly like the worker's posting service. */
  ledger: pg.Pool;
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
  await applySchema(withDatabase(ADMIN_URL, name), owner);

  const app = new pg.Pool({
    connectionString: withDatabase(ADMIN_URL, name, APP_ROLE, APP_PASSWORD),
    max: 4,
  });

  const ledger = new pg.Pool({
    connectionString: withDatabase(ADMIN_URL, name, LEDGER_ROLE, LEDGER_PASSWORD),
    max: 4,
  });

  return {
    owner,
    app,
    ledger,
    async drop() {
      await app.end();
      await ledger.end();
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
