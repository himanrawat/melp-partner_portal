/**
 * ORM-level spike checks for Drizzle: what the application code would do.
 * The schema guarantees themselves are judged by packages/db/test.
 */
import { and, eq, sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../../../../packages/db/src/testing/harness.js";
import * as schema from "../src/schema.js";

let db: TestDatabase;
let asApp: NodePgDatabase<typeof schema>;
let asLedger: NodePgDatabase<typeof schema>;
let orgA: string;
let orgB: string;

/**
 * The tenancy helper the API would use (ARCHITECTURE.md §5): one transaction,
 * organization set transaction-locally, every query on the same connection.
 */
type Tx = Parameters<Parameters<NodePgDatabase<typeof schema>["transaction"]>[0]>[0];
function withTenant<T>(orm: NodePgDatabase<typeof schema>, orgId: string, fn: (tx: Tx) => Promise<T>) {
  return orm.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.org_id', ${orgId}, true)`);
    return fn(tx);
  });
}

beforeAll(async () => {
  db = await createTestDatabase();
  asApp = drizzle(db.app, { schema });
  asLedger = drizzle(db.ledger, { schema });
  const orm = drizzle(db.owner, { schema });
  const orgs = await orm
    .insert(schema.organization)
    .values([{ name: "Fictional Partner A" }, { name: "Fictional Partner B" }])
    .returning({ id: schema.organization.id });
  [orgA, orgB] = orgs.map((o) => o.id) as [string, string];
  await orm.insert(schema.dealRegistration).values([
    { organizationId: orgA, customerName: "Customer of A" },
    { organizationId: orgB, customerName: "Customer of B" },
  ]);
});

afterAll(async () => {
  await db?.drop();
});

describe("Drizzle spike", () => {
  it("built the schema through Drizzle's migrator", async () => {
    const applied = await db.owner.query("SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations");
    expect(applied.rows[0].n).toBe(3);
  });

  it("scopes typed queries to the tenant set in the transaction", async () => {
    const rows = await withTenant(asApp, orgA, (tx) =>
      tx.select({ customer: schema.dealRegistration.customerName }).from(schema.dealRegistration),
    );
    expect(rows).toEqual([{ customer: "Customer of A" }]);
  });

  it("does not leak the tenant to the next query on the same pooled connection", async () => {
    await withTenant(asApp, orgA, (tx) => tx.select().from(schema.dealRegistration));
    const after = await asApp.select().from(schema.dealRegistration);
    expect(after).toEqual([]);
  });

  it("runs the rule lookup by event time as a typed query", async () => {
    const author = "00000000-0000-4000-8000-000000000001";
    const approver = "00000000-0000-4000-8000-000000000002";
    const [set] = await asApp
      .insert(schema.ruleSet)
      .values({ kind: "commission", scopeLevel: "track", scopeKey: "referral" })
      .returning();
    await asApp.transaction(async (tx) => {
      const [v] = await tx
        .insert(schema.ruleVersion)
        .values({
          ruleSetId: set!.id,
          version: 1,
          status: "draft",
          schemaVersion: 1,
          payload: { rateBps: 1000 },
          createdBy: author,
        })
        .returning();
      await tx.update(schema.ruleVersion).set({ status: "in_review" }).where(eq(schema.ruleVersion.id, v!.id));
      await tx
        .update(schema.ruleVersion)
        .set({ status: "approved", approvedBy: approver })
        .where(eq(schema.ruleVersion.id, v!.id));
    });

    const resolve = (at: string) =>
      asApp
        .select({ version: schema.ruleVersion.version, payload: schema.ruleVersion.payload })
        .from(schema.ruleVersion)
        .where(
          and(
            eq(schema.ruleVersion.ruleSetId, set!.id),
            eq(schema.ruleVersion.status, "approved"),
            sql`${schema.ruleVersion.effective} @> ${at}::timestamptz`,
          ),
        );
    expect(await resolve(new Date(Date.now() + 60_000).toISOString())).toEqual([
      { version: 1, payload: { rateBps: 1000 } },
    ]);
    expect(await resolve("2000-01-01T00:00:00Z")).toEqual([]);
  });

  it("posts and reads money as bigint through the ledger login", async () => {
    const owner = drizzle(db.owner, { schema });
    const [melp, partner] = await owner
      .insert(schema.ledgerAccount)
      .values([
        { organizationId: null, currency: "USD", code: "melp" },
        { organizationId: orgA, currency: "USD", code: "partner" },
      ])
      .returning({ id: schema.ledgerAccount.id });

    const big = 9_007_199_254_740_993n; // above Number.MAX_SAFE_INTEGER: must not lose precision
    await asLedger.transaction(async (tx) => {
      const [j] = await tx.insert(schema.journalEntry).values({ sourceEvent: "orm:bigint" }).returning();
      await tx.insert(schema.posting).values([
        { journalEntryId: j!.id, accountId: melp!.id, currency: "USD", amountMinor: big },
        { journalEntryId: j!.id, accountId: partner!.id, currency: "USD", amountMinor: -big },
      ]);
    });

    const seen = await withTenant(asApp, orgA, (tx) =>
      tx.select({ amount: schema.posting.amountMinor }).from(schema.posting),
    );
    expect(seen).toEqual([{ amount: -big }]);
  });
});
