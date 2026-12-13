/**
 * ORM-level spike checks for Prisma 8: what the application code would do.
 * The schema guarantees themselves are judged by packages/db/test.
 */
import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../../../../packages/db/src/testing/harness.js";
import type { Contract } from "../src/prisma/contract.d.js";
import contractJson from "../src/prisma/contract.json" with { type: "json" };

const contract = contractFromJson<Contract>(contractJson);
const silent = { info() {}, warn() {}, error() {} };

let db: TestDatabase;
let asApp: ReturnType<typeof postgres<Contract>>;
let asLedger: ReturnType<typeof postgres<Contract>>;
let asOwner: ReturnType<typeof postgres<Contract>>;
let orgA: string;
let orgB: string;

type Client = typeof asApp;
type Tx = Parameters<Parameters<Client["transaction"]>[0]>[0];

/**
 * The tenancy helper the API would use (ARCHITECTURE.md §5): one transaction,
 * organization set transaction-locally, every query through `tx`.
 */
function withTenant<T>(client: Client, orgId: string, fn: (tx: Tx) => Promise<T>) {
  return client.transaction(async (tx) => {
    await tx.execute(tx.raw.sql`SELECT set_config('app.org_id', ${orgId}, true)`.affectedCount().build());
    return fn(tx);
  });
}

beforeAll(async () => {
  db = await createTestDatabase();
  asApp = postgres<Contract>({ contract, pg: db.app, log: silent });
  asLedger = postgres<Contract>({ contract, pg: db.ledger, log: silent });
  asOwner = postgres<Contract>({ contract, pg: db.owner, log: silent });
  const a = await asOwner.orm.public.Organization.create({ name: "Fictional Partner A" });
  const b = await asOwner.orm.public.Organization.create({ name: "Fictional Partner B" });
  orgA = a.id;
  orgB = b.id;
  await asOwner.orm.public.DealRegistration.create({ organizationId: orgA, customerName: "Customer of A" });
  await asOwner.orm.public.DealRegistration.create({ organizationId: orgB, customerName: "Customer of B" });
});

afterAll(async () => {
  await db?.drop();
});

describe("Prisma 8 spike", () => {
  it("built the schema through Prisma's migrations", async () => {
    const signed = await db.owner.query("SELECT count(*)::int AS n FROM prisma.signatures");
    expect(signed.rows[0].n).toBeGreaterThan(0);
  });

  it("scopes typed queries to the tenant set in the transaction", async () => {
    const rows = await withTenant(asApp, orgA, async (tx) => await tx.orm.public.DealRegistration.all());
    expect(rows.map((r) => r.customerName)).toEqual(["Customer of A"]);
  });

  it("does not leak the tenant to the next query on the same pooled connection", async () => {
    await withTenant(asApp, orgA, async (tx) => await tx.orm.public.DealRegistration.all());
    const after = await asApp.orm.public.DealRegistration.all();
    expect(after).toEqual([]);
  });

  it("runs the rule lookup by event time (raw lane, and typed builder with a raw fragment)", async () => {
    const author = "00000000-0000-4000-8000-000000000001";
    const approver = "00000000-0000-4000-8000-000000000002";
    const set = await asApp.orm.public.RuleSet.create({
      kind: "commission",
      scopeLevel: "track",
      scopeKey: "referral",
    });
    await asApp.transaction(async (tx) => {
      const v = await tx.orm.public.RuleVersion.create({
        ruleSetId: set.id,
        version: 1,
        status: "draft",
        schemaVersion: 1,
        payload: { rateBps: 1000 },
        createdBy: author,
      });
      await tx.orm.public.RuleVersion.where({ id: v.id }).update({ status: "in_review" });
      await tx.orm.public.RuleVersion.where({ id: v.id }).update({ status: "approved", approvedBy: approver });
    });

    const resolve = async (at: string) => {
      const rows = await asApp.query(
        asApp.raw.sql`SELECT version FROM rule_version
                       WHERE rule_set_id = ${set.id} AND status = 'approved'
                         AND effective @> ${at}::timestamptz`
          .returnsRow({ version: "pg/int4@1" })
          .build(),
      );
      return rows.map((r) => r.version);
    };
    expect(await resolve(new Date(Date.now() + 60_000).toISOString())).toEqual([1]);
    expect(await resolve("2000-01-01T00:00:00Z")).toEqual([]);

    // The same lookup in the typed SQL builder, with a typed raw fragment for
    // the range operator (suggested in review): the rest of the query stays typed.
    const resolveTyped = async (at: string) => {
      const rows = await asApp.query(
        asApp.sql.public.rule_version
          .select("version")
          .where((f, fn) =>
            fn.and(
              fn.eq(f.rule_set_id, set.id),
              fn.eq(f.status, "approved"),
              fn.raw`${f.effective} @> ${at}::timestamptz`.returns("pg/bool@1"),
            ),
          )
          .build(),
      );
      return rows.map((r) => r.version);
    };
    expect(await resolveTyped(new Date(Date.now() + 60_000).toISOString())).toEqual([1]);
    expect(await resolveTyped("2000-01-01T00:00:00Z")).toEqual([]);
  });

  it("posts and reads money as bigint through the ledger login", async () => {
    const melp = await asOwner.orm.public.LedgerAccount.create({ organizationId: null, currency: "USD", code: "melp" });
    const partner = await asOwner.orm.public.LedgerAccount.create({
      organizationId: orgA,
      currency: "USD",
      code: "partner",
    });

    const big = 9_007_199_254_740_993n; // above Number.MAX_SAFE_INTEGER: must not lose precision
    await asLedger.transaction(async (tx) => {
      const j = await tx.orm.public.JournalEntry.create({ sourceEvent: "orm:bigint" });
      await tx.orm.public.Posting.create({
        journalEntryId: j.id,
        accountId: melp.id,
        currency: "USD",
        amountMinor: big,
      });
      await tx.orm.public.Posting.create({
        journalEntryId: j.id,
        accountId: partner.id,
        currency: "USD",
        amountMinor: -big,
      });
    });

    // .all() returns a thenable AsyncIterableResult, not a Promise: `return await` it.
    const seen = await withTenant(asApp, orgA, async (tx) => await tx.orm.public.Posting.all());
    expect(seen.map((p) => p.amountMinor)).toEqual([-big]);
  });
});
