import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { Test } from "@nestjs/testing";
import { schema } from "@melp/db";
import { createTestDatabase, insertTestDeal, type TestDatabase } from "@melp/db/testing";
import { sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../../app.module.js";
import { configureApp } from "../http/configure-app.js";
import { Database, NestedTransactionError, PG_POOL, UnsafeDatabaseLoginError, createPool, probe } from "./database.js";
import { InvalidTenantContextError, type TenantContext } from "./tenant-context.js";

const settings = { poolMax: 1, statementTimeoutMs: 15_000, connectTimeoutMs: 2_000 };
const userId = "00000000-0000-4000-8000-0000000000aa";

let db: TestDatabase;
let orgA: string;
let orgB: string;
let pool: pg.Pool;
let database: Database;

const asTenant = (organizationId: string): TenantContext => ({ organizationId, userId, actorKind: "partner_member" });

/** A deal registration's required columns, as test fixtures, written by the tenant's own user. */
const testDeal = (organizationId: string, customerName: string) => ({
  organizationId,
  customerName,
  customerCountry: "ZZ",
  contactName: "Test Contact",
  contactEmail: "contact@example.test",
  title: "Test deal",
  description: "Test fixture",
  createdBy: userId,
});

beforeAll(async () => {
  db = await createTestDatabase();
  const orgs = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name) VALUES ('Fictional Partner A'), ('Fictional Partner B') RETURNING id",
  );
  [orgA, orgB] = orgs.rows.map((r) => r.id) as [string, string];
  await insertTestDeal(db.owner, orgA, "Customer of A");
  await insertTestDeal(db.owner, orgB, "Customer of B");
  // One connection, so every test below reuses the same pooled session.
  pool = createPool({ url: db.urls.app, ...settings });
  database = new Database(pool);
  await database.onModuleInit();
});

afterAll(async () => {
  await database?.onApplicationShutdown();
  await db?.drop();
});

/**
 * Creates a throwaway login (cluster-wide, so uniquely named), runs `setup`
 * as the owner with `{role}` substituted, then returns whether the API's
 * startup check accepts that login. Cleans up after itself.
 */
async function startupWith(setup: string, options: { inherit?: boolean } = {}): Promise<string> {
  const role = `api_check_${randomUUID().replaceAll("-", "").slice(0, 8)}`;
  await db.owner.query(
    `CREATE ROLE ${role} LOGIN PASSWORD 'x' NOSUPERUSER ${options.inherit === false ? "NOINHERIT" : "INHERIT"}`,
  );
  const helper = `${role}_helper`;
  try {
    await db.owner.query(setup.replaceAll("{role}", role).replaceAll("{helper}", helper));
    const url = new URL(db.urls.app);
    url.username = role;
    url.password = "x";
    const rolePool = createPool({ url: url.toString(), ...settings });
    try {
      return await new Database(rolePool).onModuleInit().then(
        () => "accepted",
        (error: Error) => error.message,
      );
    } finally {
      await rolePool.end();
    }
  } finally {
    await db.owner.query(`DROP OWNED BY ${role}; DROP ROLE ${role}`);
    await db.owner.query(`DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${helper}') THEN
      EXECUTE 'DROP OWNED BY ${helper}'; EXECUTE 'DROP ROLE ${helper}'; END IF; END $$`);
  }
}

describe("startup check", () => {
  it("accepts melp_app", async () => {
    await expect(new Database(pool).onModuleInit()).resolves.toBeUndefined();
  });

  it("refuses a superuser login", async () => {
    const ownerPool = createPool({ url: db.urls.owner, ...settings });
    try {
      await expect(new Database(ownerPool).onModuleInit()).rejects.toThrow(UnsafeDatabaseLoginError);
      await expect(new Database(ownerPool).onModuleInit()).rejects.toThrow(/superuser/);
    } finally {
      await ownerPool.end();
    }
  });

  it("refuses melp_ledger, which can change the ledger", async () => {
    const ledgerPool = createPool({ url: db.urls.ledger, ...settings });
    try {
      await expect(new Database(ledgerPool).onModuleInit()).rejects.toThrow(/can change ledger tables/);
    } finally {
      await ledgerPool.end();
    }
  });

  it("refuses a login with BYPASSRLS", async () => {
    expect(await startupWith("ALTER ROLE {role} BYPASSRLS")).toMatch(/BYPASSRLS/);
  });

  it("refuses an inheriting member of melp_ledger", async () => {
    expect(await startupWith("GRANT melp_ledger TO {role}")).toMatch(/can change ledger tables/);
  });

  it("refuses a non-inheriting member of melp_ledger (it could SET ROLE)", async () => {
    expect(await startupWith("GRANT melp_ledger TO {role} WITH INHERIT FALSE", { inherit: false })).toMatch(
      /belongs to role "melp_ledger"/,
    );
  });

  it("refuses a login granted INSERT on posting directly", async () => {
    expect(await startupWith("GRANT INSERT ON posting TO {role}")).toMatch(/can change ledger tables/);
  });

  it("refuses a column-level UPDATE grant on posting", async () => {
    expect(await startupWith("GRANT UPDATE (amount_minor) ON posting TO {role}")).toMatch(/can change ledger tables/);
  });

  it("refuses membership in a role that can only TRUNCATE posting", async () => {
    expect(
      await startupWith(
        "CREATE ROLE {helper} NOLOGIN; GRANT TRUNCATE ON posting TO {helper}; GRANT {helper} TO {role} WITH INHERIT FALSE",
        { inherit: false },
      ),
    ).toMatch(/belongs to role/);
  });

  it("refuses a login that owns a table in another schema", async () => {
    expect(
      await startupWith(
        "CREATE SCHEMA {role}_s AUTHORIZATION {role}; CREATE TABLE {role}_s.t (id int); ALTER TABLE {role}_s.t OWNER TO {role}",
      ),
    ).toMatch(/owns tables/);
  });

  it("refuses to start on a database that is not migrated", async () => {
    const empty = `api_empty_${randomUUID().replaceAll("-", "").slice(0, 8)}`;
    await db.owner.query(`CREATE DATABASE ${empty}`);
    const url = new URL(db.urls.app);
    url.pathname = `/${empty}`;
    const emptyPool = createPool({ url: url.toString(), ...settings });
    try {
      await expect(new Database(emptyPool).onModuleInit()).rejects.toThrow(/not migrated/);
    } finally {
      await emptyPool.end();
      await db.owner.query(`DROP DATABASE ${empty} WITH (FORCE)`);
    }
  });
});

describe("withTenant", () => {
  it("scopes typed queries to the tenant and sets the full context", async () => {
    const result = await database.withTenant(asTenant(orgA), async (tx) => ({
      deals: await tx.select({ customer: schema.dealRegistration.customerName }).from(schema.dealRegistration),
      context: (
        await tx.execute<{ org: string; user: string; actor: string }>(sql`
          SELECT current_setting('app.org_id') AS org, current_setting('app.user_id') AS user,
                 current_setting('app.actor_kind') AS actor`)
      ).rows[0],
    }));
    expect(result.deals).toEqual([{ customer: "Customer of A" }]);
    expect(result.context).toEqual({ org: orgA, user: userId, actor: "partner_member" });
  });

  it("does not leak the tenant to the next query on the same pooled connection", async () => {
    await database.withTenant(asTenant(orgA), (tx) => tx.select().from(schema.dealRegistration));
    const after = await pool.query("SELECT * FROM deal_registration");
    expect(after.rowCount).toBe(0);
    const setting = await pool.query<{ org: string | null }>("SELECT current_setting('app.org_id', true) AS org");
    expect(setting.rows[0]!.org || null).toBeNull();
  });

  it("rolls back everything when the callback throws", async () => {
    await expect(
      database.withTenant(asTenant(orgA), async (tx) => {
        await tx.insert(schema.dealRegistration).values(testDeal(orgA, "rolled back"));
        throw new Error("use case failed");
      }),
    ).rejects.toThrow("use case failed");
    const rows = await db.owner.query("SELECT 1 FROM deal_registration WHERE customer_name = 'rolled back'");
    expect(rows.rowCount).toBe(0);
  });

  it("refuses to write another tenant's row", async () => {
    const error = await database
      .withTenant(asTenant(orgA), (tx) => tx.insert(schema.dealRegistration).values(testDeal(orgB, "planted")))
      .catch((e: unknown) => e);
    // Drizzle wraps the PostgreSQL error; the original is the cause.
    const cause = (error as { cause?: { code?: string; message?: string } }).cause;
    expect(cause?.code).toBe("42501");
    expect(cause?.message).toMatch(/row-level security/);
  });

  it("refuses a nested withTenant and rolls back the outer transaction", async () => {
    await expect(
      database.withTenant(asTenant(orgA), async (tx) => {
        await tx.insert(schema.dealRegistration).values(testDeal(orgA, "outer write"));
        await database.withTenant(asTenant(orgA), async () => undefined);
      }),
    ).rejects.toThrow(NestedTransactionError);
    const rows = await db.owner.query("SELECT 1 FROM deal_registration WHERE customer_name = 'outer write'");
    expect(rows.rowCount).toBe(0);
  });

  it("still allows sequential calls", async () => {
    const first = await database.withTenant(asTenant(orgA), (tx) => tx.select().from(schema.dealRegistration));
    const second = await database.withTenant(asTenant(orgB), (tx) => tx.select().from(schema.dealRegistration));
    expect([first.length, second.length]).toEqual([1, 1]);
  });

  it("rejects a malformed context before touching the database", async () => {
    let ran = false;
    expect(() =>
      database.withTenant({ ...asTenant(orgA), organizationId: "" }, async () => {
        ran = true;
      }),
    ).toThrow(InvalidTenantContextError);
    expect(() =>
      database.withTenant({ ...asTenant(orgA), actorKind: "admin" as never }, async () => {
        ran = true;
      }),
    ).toThrow(InvalidTenantContextError);
    expect(ran).toBe(false);
  });
});

describe("pool settings", () => {
  it("applies the statement timeout to every connection", async () => {
    const result = await pool.query<{ statement_timeout: string }>("SHOW statement_timeout");
    expect(result.rows[0]!.statement_timeout).toBe("15s");
  });
});

describe("ping", () => {
  it("is true while the database answers", async () => {
    await expect(database.ping(2_000)).resolves.toBe(true);
  });

  it("is false, within its timeout, when the database cannot be reached", async () => {
    const unreachable = createPool({ url: "postgresql://melp_app:x@127.0.0.1:1/none", ...settings });
    const started = Date.now();
    try {
      await expect(new Database(unreachable).ping(1_000)).resolves.toBe(false);
      expect(Date.now() - started).toBeLessThan(2_500);
    } finally {
      await unreachable.end();
    }
  });
});

describe("probe", () => {
  it("frees the connection when a query outlives its timeout", async () => {
    const one = createPool({ url: db.urls.app, ...settings });
    try {
      const started = Date.now();
      await expect(probe(one, "SELECT pg_sleep(5)", 100)).resolves.toBe(false);
      expect(Date.now() - started).toBeLessThan(1_000);
      // Pool size 1: this only succeeds quickly if the timed-out client was not kept busy.
      const quick = Date.now();
      await expect(one.query("SELECT 1 AS ok")).resolves.toMatchObject({ rows: [{ ok: 1 }] });
      expect(Date.now() - quick).toBeLessThan(1_000);
    } finally {
      await one.end();
    }
  });
});

describe("in the running API", () => {
  it("reports ready with the database, and closes the pool on shutdown", async () => {
    process.env.NODE_ENV = "test";
    process.env.DATABASE_URL = db.urls.app;
    process.env.AUTH_DATABASE_URL = db.urls.auth;
    process.env.BETTER_AUTH_SECRET = "integration-test-secret-at-least-32-chars";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.listen(0);
    const apiPool = app.get<pg.Pool>(PG_POOL);
    try {
      const res = await fetch(`${await app.getUrl()}/health/ready`);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ status: "ok", checks: { database: "ok" } });
    } finally {
      await app.close();
    }
    expect(apiPool.ended).toBe(true);
  });
});
