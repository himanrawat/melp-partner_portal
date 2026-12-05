import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, inTransaction, type TestDatabase } from "../src/testing/index.js";

let db: TestDatabase;
let orgA: string;
let orgB: string;
let melpUsd: string;
let partnerAUsd: string;
let partnerBUsd: string;
let melpEur: string;

type Line = [account: string, currency: string, amountMinor: number];

const post = (c: pg.PoolClient, source: string, lines: Line[]) =>
  c
    .query<{ id: string }>("INSERT INTO journal_entry (source_event) VALUES ($1) RETURNING id", [source])
    .then(async (r) => {
      const journal = r.rows[0]!.id;
      for (const [account, currency, amount] of lines) {
        await c.query(
          "INSERT INTO posting (journal_entry_id, account_id, currency, amount_minor) VALUES ($1, $2, $3, $4)",
          [journal, account, currency, amount],
        );
      }
      return journal;
    });

beforeAll(async () => {
  db = await createTestDatabase();
  const orgs = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name) VALUES ('Fictional Partner A'), ('Fictional Partner B') RETURNING id",
  );
  [orgA, orgB] = orgs.rows.map((r) => r.id) as [string, string];
  const account = (org: string | null, currency: string, code: string) =>
    db.owner
      .query<{ id: string }>(
        "INSERT INTO ledger_account (organization_id, currency, code) VALUES ($1, $2, $3) RETURNING id",
        [org, currency, code],
      )
      .then((r) => r.rows[0]!.id);
  melpUsd = await account(null, "USD", "melp:commission-expense");
  melpEur = await account(null, "EUR", "melp:commission-expense");
  partnerAUsd = await account(orgA, "USD", "partner:commission-payable");
  partnerBUsd = await account(orgB, "USD", "partner:commission-payable");
});

afterAll(async () => {
  await db?.drop();
});

describe("posting (as the ledger service)", () => {
  it("accepts a balanced journal", async () => {
    await expect(
      inTransaction(db.ledger, {}, (c) =>
        post(c, "earning:balanced", [
          [melpUsd, "USD", 2_500],
          [partnerAUsd, "USD", -2_500],
        ]),
      ),
    ).resolves.toBeTypeOf("string");
  });

  it("rejects an unbalanced journal at commit", async () => {
    await expect(
      inTransaction(db.ledger, {}, (c) =>
        post(c, "earning:unbalanced", [
          [melpUsd, "USD", 2_500],
          [partnerAUsd, "USD", -2_400],
        ]),
      ),
    ).rejects.toThrow(/does not balance/);
  });

  it("rejects a single-posting journal", async () => {
    await expect(
      inTransaction(db.ledger, {}, (c) => post(c, "earning:single", [[melpUsd, "USD", 100]])),
    ).rejects.toThrow(/at least 2/);
  });

  it("rejects an empty journal", async () => {
    await expect(inTransaction(db.ledger, {}, (c) => post(c, "earning:empty", []))).rejects.toThrow(
      /0 posting\(s\)/,
    );
  });

  it("is not fooled by a temporary table named posting", async () => {
    await expect(
      inTransaction(db.ledger, {}, async (c) => {
        await c.query(
          "CREATE TEMP TABLE posting (journal_entry_id uuid, currency char(3), amount_minor bigint) ON COMMIT DROP",
        );
        const journal = await c
          .query<{ id: string }>("INSERT INTO journal_entry (source_event) VALUES ('earning:temp-hijack') RETURNING id")
          .then((r) => r.rows[0]!.id);
        await c.query("INSERT INTO pg_temp.posting VALUES ($1, 'USD', 50), ($1, 'USD', -50)", [journal]);
        await c.query(
          `INSERT INTO public.posting (journal_entry_id, account_id, currency, amount_minor)
           VALUES ($1, $2, 'USD', 100), ($1, $3, 'USD', -90)`,
          [journal, melpUsd, partnerAUsd],
        );
      }),
    ).rejects.toThrow(/does not balance/);
  });

  it("rejects a posting whose currency differs from its account", async () => {
    await expect(
      inTransaction(db.ledger, {}, (c) =>
        post(c, "earning:fx", [
          [melpEur, "USD", 100],
          [partnerAUsd, "USD", -100],
        ]),
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("posts a source event only once, so a retried job cannot pay twice", async () => {
    const lines: Line[] = [
      [melpUsd, "USD", 700],
      [partnerAUsd, "USD", -700],
    ];
    await inTransaction(db.ledger, {}, (c) => post(c, "earning:retry-me", lines));
    await expect(
      inTransaction(db.ledger, {}, (c) => post(c, "earning:retry-me", lines)),
    ).rejects.toThrow(/duplicate key/);
  });
});

describe("append-only", () => {
  it("refuses to change or delete posted money, for every login", async () => {
    for (const pool of [db.ledger, db.app]) {
      await expect(pool.query("UPDATE posting SET amount_minor = 1")).rejects.toThrow(/permission denied/);
      await expect(pool.query("DELETE FROM journal_entry")).rejects.toThrow(/permission denied/);
    }
  });

  it("refuses changes even from the owner", async () => {
    await inTransaction(db.ledger, {}, (c) =>
      post(c, "earning:owner-tamper", [
        [melpUsd, "USD", 300],
        [partnerAUsd, "USD", -300],
      ]),
    );
    await expect(db.owner.query("UPDATE posting SET amount_minor = 1")).rejects.toThrow(/append-only/);
    await expect(db.owner.query("DELETE FROM journal_entry")).rejects.toThrow(/append-only/);
  });
});

describe("the API role (melp_app)", () => {
  it("cannot post, even when it claims to be the posting service", async () => {
    await expect(
      inTransaction(db.app, { orgId: orgA, actorKind: "posting_service" }, (c) =>
        post(c, "earning:self-paid", [
          [melpUsd, "USD", 1_000_000],
          [partnerAUsd, "USD", -1_000_000],
        ]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("sees only its own partner's postings and journals", async () => {
    await inTransaction(db.ledger, {}, (c) =>
      post(c, "earning:for-b", [
        [melpUsd, "USD", 900],
        [partnerBUsd, "USD", -900],
      ]),
    );
    const seenByA = await inTransaction(db.app, { orgId: orgA }, async (c) => ({
      postings: await c.query<{ account_id: string }>("SELECT account_id FROM posting"),
      journals: await c.query<{ source_event: string }>("SELECT source_event FROM journal_entry"),
    }));
    expect(seenByA.postings.rowCount).toBeGreaterThan(0);
    expect(seenByA.postings.rows.every((r) => r.account_id === partnerAUsd)).toBe(true);
    expect(seenByA.journals.rows.map((r) => r.source_event)).not.toContain("earning:for-b");
  });

  it("sees nothing without an organization, whatever actor it claims", async () => {
    const seen = await inTransaction(db.app, { actorKind: "posting_service" }, async (c) => ({
      postings: (await c.query("SELECT 1 FROM posting")).rowCount,
      journals: (await c.query("SELECT 1 FROM journal_entry")).rowCount,
      accounts: (await c.query("SELECT 1 FROM ledger_account")).rowCount,
    }));
    expect(seen).toEqual({ postings: 0, journals: 0, accounts: 0 });
  });
});
