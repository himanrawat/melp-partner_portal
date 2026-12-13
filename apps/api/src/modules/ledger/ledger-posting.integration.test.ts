import { randomUUID } from "node:crypto";
import { OUTBOX_REGISTRY } from "@melp/contracts";
import { createTestDatabase, type TestDatabase } from "@melp/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BlockedConsumerError } from "../../platform/outbox/consumer-host.js";
import { assertLedgerLogin, LedgerPostingConsumer } from "./ledger-posting.consumer.js";

let db: TestDatabase;
let consumer: LedgerPostingConsumer;
let orgA: string;
let orgB: string;
let debit: string;
let credit: string;
let foreign: string;

beforeAll(async () => {
  db = await createTestDatabase();
  const orgs = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name) VALUES ('Fictional A'), ('Fictional B') RETURNING id",
  );
  [orgA, orgB] = orgs.rows.map((r) => r.id) as [string, string];
  const accounts = await db.owner.query<{ id: string }>(
    `INSERT INTO ledger_account (organization_id, currency, code)
      VALUES ($1, 'USD', 'partner-earned'), (NULL, 'USD', 'melp-offset'), ($2, 'USD', 'foreign-earned') RETURNING id`,
    [orgA, orgB],
  );
  [debit, credit, foreign] = accounts.rows.map((r) => r.id) as [string, string, string];
  consumer = new LedgerPostingConsumer(db.ledger, OUTBOX_REGISTRY);
});

afterAll(async () => {
  await db?.drop();
});

async function event(payload: object, organizationId = orgA): Promise<string> {
  const id = randomUUID();
  await db.owner.query(
    `INSERT INTO outbox_event (id, topic, schema_version, organization_id, payload)
     VALUES ($1, 'ledger.journal_requested', 1, $2, $3::jsonb)`,
    [id, organizationId, JSON.stringify(payload)],
  );
  return id;
}

const payload = (overrides: Record<string, string> = {}) => ({
  debitAccountId: debit,
  creditAccountId: credit,
  currency: "USD",
  amountMinor: "125",
  ...overrides,
});

describe("ledger posting consumer", () => {
  it("starts only with the non-owner ledger login", async () => {
    await expect(assertLedgerLogin(db.ledger)).resolves.toBeUndefined();
    await expect(assertLedgerLogin(db.app)).rejects.toThrow(/ledger write capabilities/);
    await expect(assertLedgerLogin(db.owner)).rejects.toThrow(/owner, bypass/);
  });

  it("posts a balanced journal once, and repairs a missing receipt without duplicating money", async () => {
    const id = await event(payload());
    expect(await consumer.run(id)).toBe("handled");
    expect(await consumer.run(id)).toBe("duplicate");
    const entries = await db.owner.query<{ amount_minor: string; currency: string }>(
      `SELECT p.amount_minor::text AS amount_minor, p.currency FROM posting p
       JOIN journal_entry j ON j.id = p.journal_entry_id WHERE j.source_event = $1 ORDER BY p.amount_minor`,
      [`outbox:${id}`],
    );
    expect(entries.rows).toEqual([
      { amount_minor: "-125", currency: "USD" },
      { amount_minor: "125", currency: "USD" },
    ]);
    await db.owner.query("DELETE FROM outbox_receipt WHERE event_id = $1", [id]);
    expect(await consumer.run(id)).toBe("handled");
    const count = await db.owner.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM journal_entry WHERE source_event = $1",
      [`outbox:${id}`],
    );
    expect(count.rows[0]?.count).toBe(1);
  });

  it("blocks a request that names another partner's ledger account", async () => {
    const id = await event(payload({ debitAccountId: foreign }));
    await expect(consumer.run(id)).rejects.toBeInstanceOf(BlockedConsumerError);
    const journals = await db.owner.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM journal_entry WHERE source_event = $1",
      [`outbox:${id}`],
    );
    expect(journals.rows[0]?.count).toBe(0);
    const blocked = await db.owner.query<{ error_type: string }>(
      "SELECT error_type FROM outbox_consumer_block WHERE event_id = $1",
      [id],
    );
    expect(blocked.rows).toEqual([{ error_type: "LedgerScopeMismatch" }]);
  });
});
