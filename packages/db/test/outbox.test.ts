/**
 * The transactional outbox's database guarantees (ADR 0006), tested as the
 * real logins: melp_app (API), melp_worker (relay), melp_ledger.
 */
import { randomUUID } from "node:crypto";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../src/testing/index.js";

let db: TestDatabase;
let orgA: string;
let orgB: string;

/** Runs fn in one transaction with the API's tenant settings, then commits. */
async function asTenant<T>(
  pool: pg.Pool,
  ctx: { orgId?: string; actorKind?: string },
  fn: (c: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    if (ctx.orgId) await c.query("SELECT set_config('app.org_id', $1, true)", [ctx.orgId]);
    if (ctx.actorKind) await c.query("SELECT set_config('app.actor_kind', $1, true)", [ctx.actorKind]);
    const result = await fn(c);
    await c.query("COMMIT");
    return result;
  } catch (error) {
    await c.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    c.release();
  }
}

/** SQL for the event's organization: the session's current one, none, or a literal id. */
const organizationSql = (organization: string | "current" | null) => {
  if (organization === "current") return "app_current_org()";
  if (organization === null) return "NULL";
  return `'${organization}'::uuid`;
};

const insertEvent = (
  c: pg.PoolClient,
  organization: string | "current" | null,
  overrides: Record<string, unknown> = {},
) => {
  const event = {
    id: randomUUID(),
    topic: "deal.accepted",
    schema_version: 1,
    payload: { dealId: randomUUID() },
    ...overrides,
  };
  const org = organizationSql(organization);
  return c
    .query(
      `INSERT INTO outbox_event (id, topic, schema_version, organization_id, payload) VALUES ($1, $2, $3, ${org}, $4)`,
      [event.id, event.topic, event.schema_version, JSON.stringify(event.payload)],
    )
    .then(() => event.id);
};

const exists = async (id: string) =>
  (await db.owner.query("SELECT 1 FROM outbox_event WHERE id = $1", [id])).rowCount === 1;

beforeAll(async () => {
  db = await createTestDatabase();
  const orgs = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name) VALUES ('Fictional Partner A'), ('Fictional Partner B') RETURNING id",
  );
  [orgA, orgB] = orgs.rows.map((r) => r.id) as [string, string];
});

afterAll(async () => {
  await db?.drop();
});

describe("the API (melp_app) writing events", () => {
  it("writes an event for its own tenant, which then commits", async () => {
    const id = await asTenant(db.app, { orgId: orgA, actorKind: "partner_member" }, (c) => insertEvent(c, "current"));
    const row = await db.owner.query("SELECT organization_id, status, attempts FROM outbox_event WHERE id = $1", [id]);
    expect(row.rows[0]).toEqual({ organization_id: orgA, status: "pending", attempts: 0 });
  });

  it("loses the event when the business transaction rolls back", async () => {
    let id = "";
    await expect(
      asTenant(db.app, { orgId: orgA, actorKind: "partner_member" }, async (c) => {
        id = await insertEvent(c, "current");
        throw new Error("business change failed");
      }),
    ).rejects.toThrow("business change failed");
    expect(await exists(id)).toBe(false);
  });

  it("cannot write an event for another organization", async () => {
    await expect(
      asTenant(db.app, { orgId: orgA, actorKind: "partner_member" }, (c) => insertEvent(c, orgB)),
    ).rejects.toThrow(/row-level security/);
  });

  it("cannot write a global (no-organization) event as a partner", async () => {
    await expect(
      asTenant(db.app, { orgId: orgA, actorKind: "partner_member" }, (c) => insertEvent(c, null)),
    ).rejects.toThrow(/row-level security/);
    await expect(asTenant(db.app, {}, (c) => insertEvent(c, null))).rejects.toThrow(/row-level security/);
  });

  it("can write a global event in a Melp-staff transaction", async () => {
    const id = await asTenant(db.app, { actorKind: "melp_staff" }, (c) =>
      insertEvent(c, null, { topic: "commercial_rule.approved" }),
    );
    expect(await exists(id)).toBe(true);
  });

  it("cannot read, change or delete events, or set relay columns", async () => {
    await asTenant(db.app, { orgId: orgA, actorKind: "partner_member" }, (c) => insertEvent(c, "current"));
    for (const sql of [
      "SELECT id FROM outbox_event",
      "UPDATE outbox_event SET attempts = 1",
      "DELETE FROM outbox_event",
    ]) {
      await expect(asTenant(db.app, { orgId: orgA }, (c) => c.query(sql))).rejects.toThrow(/permission denied/);
    }
    await expect(
      asTenant(db.app, { orgId: orgA, actorKind: "partner_member" }, (c) =>
        c.query(
          `INSERT INTO outbox_event (id, topic, schema_version, organization_id, payload, status, published_at)
           VALUES ($1, 'deal.accepted', 1, app_current_org(), '{}', 'published', now())`,
          [randomUUID()],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("cannot read or write receipts", async () => {
    await expect(db.app.query("SELECT 1 FROM outbox_receipt")).rejects.toThrow(/permission denied/);
  });
});

describe("the database refuses malformed events", () => {
  const cases: Array<[string, Record<string, unknown>, RegExp]> = [
    ["a topic that is not area.event", { topic: "DealAccepted" }, /outbox_event_topic_format/],
    ["a schema version below 1", { schema_version: 0 }, /outbox_event_schema_version_positive/],
    ["a payload over 8 KB", { payload: { blob: "x".repeat(9000) } }, /outbox_event_payload_size/],
  ];
  for (const [name, overrides, error] of cases) {
    it(`refuses ${name}`, async () => {
      await expect(
        asTenant(db.app, { orgId: orgA, actorKind: "partner_member" }, (c) => insertEvent(c, "current", overrides)),
      ).rejects.toThrow(error);
    });
  }

  it("refuses an unknown status and a published row without its time", async () => {
    const id = await asTenant(db.app, { orgId: orgA, actorKind: "partner_member" }, (c) => insertEvent(c, "current"));
    await expect(db.worker.query("UPDATE outbox_event SET status = 'done' WHERE id = $1", [id])).rejects.toThrow(
      /outbox_event_status_values/,
    );
    await expect(db.worker.query("UPDATE outbox_event SET status = 'published' WHERE id = $1", [id])).rejects.toThrow(
      /outbox_event_published_has_time/,
    );
    await expect(
      db.worker.query("UPDATE outbox_event SET last_error_type = 'boom: secret@example.com' WHERE id = $1", [id]),
    ).rejects.toThrow(/outbox_event_error_type_format/);
  });
});

describe("the relay (melp_worker)", () => {
  it("claims due events and fences outcomes by claim token", async () => {
    const id = await asTenant(db.app, { orgId: orgA, actorKind: "partner_member" }, (c) => insertEvent(c, "current"));
    const token = randomUUID();
    const claimed = await db.worker.query<{ id: string; topic: string; schema_version: number }>(
      `UPDATE outbox_event SET claimed_until = now() + interval '30 seconds', claim_token = $2
        WHERE id IN (SELECT id FROM outbox_event
                      WHERE status = 'pending' AND next_attempt_at <= now()
                        AND (claimed_until IS NULL OR claimed_until < now()) AND id = $1
                      ORDER BY next_attempt_at, id LIMIT 10 FOR UPDATE SKIP LOCKED)
        RETURNING id, topic, schema_version`,
      [id, token],
    );
    expect(claimed.rows).toEqual([{ id, topic: "deal.accepted", schema_version: 1 }]);

    const stale = await db.worker.query(
      "UPDATE outbox_event SET status = 'published', published_at = now(), claimed_until = NULL WHERE id = $1 AND status = 'pending' AND claim_token = $2",
      [id, randomUUID()],
    );
    expect(stale.rowCount).toBe(0);
    const fenced = await db.worker.query(
      "UPDATE outbox_event SET status = 'published', published_at = now(), claimed_until = NULL WHERE id = $1 AND status = 'pending' AND claim_token = $2",
      [id, token],
    );
    expect(fenced.rowCount).toBe(1);
  });

  it("cannot read an event's payload or organization", async () => {
    await expect(db.worker.query("SELECT payload FROM outbox_event")).rejects.toThrow(/permission denied/);
    await expect(db.worker.query("SELECT organization_id FROM outbox_event")).rejects.toThrow(/permission denied/);
  });

  it("cannot insert or delete events, or change their content", async () => {
    await expect(
      db.worker.query(
        "INSERT INTO outbox_event (id, topic, schema_version, payload) VALUES ($1, 'deal.accepted', 1, '{}')",
        [randomUUID()],
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(db.worker.query("DELETE FROM outbox_event")).rejects.toThrow(/permission denied/);
    await expect(db.worker.query("UPDATE outbox_event SET topic = 'deal.rejected'")).rejects.toThrow(
      /permission denied/,
    );
  });

  it("reads receipts but cannot write them", async () => {
    await expect(db.worker.query("SELECT event_id, consumer FROM outbox_receipt")).resolves.toBeDefined();
    await expect(
      db.worker.query("INSERT INTO outbox_receipt (event_id, consumer) VALUES ($1, 'ledger.post_earning')", [
        randomUUID(),
      ]),
    ).rejects.toThrow(/permission denied/);
  });

  it("cannot read partner data or touch the ledger", async () => {
    for (const sql of [
      "SELECT 1 FROM deal_registration",
      "SELECT 1 FROM organization",
      "SELECT 1 FROM posting",
      "SELECT 1 FROM journal_entry",
      "INSERT INTO journal_entry (source_event) VALUES ('worker:not-allowed')",
    ]) {
      await expect(db.worker.query(sql)).rejects.toThrow(/permission denied/);
    }
  });
});

describe("a consumer login (melp_ledger)", () => {
  const publishedEvent = async () => {
    const id = await asTenant(db.app, { orgId: orgA, actorKind: "partner_member" }, (c) => insertEvent(c, "current"));
    return id;
  };

  it("reads the event it handles, but not the relay's columns", async () => {
    const id = await publishedEvent();
    const row = await db.ledger.query("SELECT topic, schema_version, organization_id FROM outbox_event WHERE id = $1", [
      id,
    ]);
    expect(row.rows[0]).toEqual({ topic: "deal.accepted", schema_version: 1, organization_id: orgA });
    await expect(db.ledger.query("SELECT claim_token FROM outbox_event")).rejects.toThrow(/permission denied/);
    await expect(db.ledger.query("UPDATE outbox_event SET topic = 'x.y'")).rejects.toThrow(/permission denied/);
  });

  it("writes a ledger.* receipt once: the second insert conflicts and returns nothing", async () => {
    const id = await publishedEvent();
    const insert =
      "INSERT INTO outbox_receipt (event_id, consumer) VALUES ($1, 'ledger.test') ON CONFLICT (event_id, consumer) DO NOTHING RETURNING event_id";
    expect((await db.ledger.query(insert, [id])).rowCount).toBe(1);
    expect((await db.ledger.query(insert, [id])).rowCount).toBe(0);
  });

  it("cannot write or read another area's receipts or blocks", async () => {
    const id = await publishedEvent();
    await db.owner.query("INSERT INTO outbox_receipt (event_id, consumer) VALUES ($1, 'notify.email')", [id]);
    await expect(
      db.ledger.query("INSERT INTO outbox_receipt (event_id, consumer) VALUES ($1, 'notify.sms')", [id]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      db.ledger.query(
        "INSERT INTO outbox_consumer_block (event_id, consumer, error_type) VALUES ($1, 'notify.sms', 'Bad')",
        [id],
      ),
    ).rejects.toThrow(/row-level security/);
    expect((await db.ledger.query("SELECT 1 FROM outbox_receipt WHERE event_id = $1", [id])).rowCount).toBe(0);
  });

  it("records a permanent failure, which nobody but the owner can remove", async () => {
    const id = await publishedEvent();
    await db.ledger.query(
      "INSERT INTO outbox_consumer_block (event_id, consumer, error_type) VALUES ($1, 'ledger.test', 'InvalidPayload')",
      [id],
    );
    await expect(
      db.ledger.query(
        "INSERT INTO outbox_consumer_block (event_id, consumer, error_type) VALUES ($1, 'ledger.other', 'boom: secret')",
        [id],
      ),
    ).rejects.toThrow(/outbox_consumer_block_error_type_format/);
    for (const pool of [db.ledger, db.worker, db.app]) {
      await expect(pool.query("DELETE FROM outbox_consumer_block")).rejects.toThrow(/permission denied/);
      await expect(pool.query("DELETE FROM outbox_receipt")).rejects.toThrow(/permission denied/);
    }
    const seen = await db.worker.query("SELECT consumer, error_type FROM outbox_consumer_block WHERE event_id = $1", [
      id,
    ]);
    expect(seen.rows).toEqual([{ consumer: "ledger.test", error_type: "InvalidPayload" }]);
  });

  it("keeps receipt-tracking columns null until the event is published", async () => {
    const id = await publishedEvent();
    await expect(
      db.worker.query("UPDATE outbox_event SET next_receipt_check_at = now() WHERE id = $1", [id]),
    ).rejects.toThrow(/outbox_event_receipt_columns_published/);
  });
});

// The agreed grants, copied from migrations 0004 and 0006. Every column of
// every outbox table is listed, so a new column cannot pass unnoticed.
const ROLES = ["melp_app", "melp_worker", "melp_ledger"] as const;
const COLUMNS: Record<string, string[]> = {
  outbox_event: [
    "id",
    "topic",
    "schema_version",
    "organization_id",
    "payload",
    "occurred_at",
    "status",
    "published_at",
    "attempts",
    "last_error_type",
    "next_attempt_at",
    "claimed_until",
    "claim_token",
    "receipts_complete_at",
    "next_receipt_check_at",
  ],
  outbox_receipt: ["event_id", "consumer", "received_at"],
  outbox_consumer_block: ["event_id", "consumer", "error_type", "blocked_at"],
};
const RELAY_STATUS = [
  "status",
  "published_at",
  "attempts",
  "last_error_type",
  "next_attempt_at",
  "claimed_until",
  "claim_token",
];
const REPAIR_TRACKING = ["receipts_complete_at", "next_receipt_check_at"];
const GRANTED: Record<string, Partial<Record<(typeof ROLES)[number], Record<string, string[]>>>> = {
  outbox_event: {
    melp_app: { INSERT: ["id", "topic", "schema_version", "organization_id", "payload"] },
    melp_worker: {
      SELECT: ["id", "topic", "schema_version", "occurred_at", ...RELAY_STATUS, ...REPAIR_TRACKING],
      UPDATE: [...RELAY_STATUS, ...REPAIR_TRACKING],
    },
    melp_ledger: { SELECT: ["id", "topic", "schema_version", "organization_id", "payload"] },
  },
  outbox_receipt: {
    melp_worker: { SELECT: ["event_id", "consumer"] },
    melp_ledger: { SELECT: ["event_id", "consumer"], INSERT: ["event_id", "consumer"] },
  },
  outbox_consumer_block: {
    melp_worker: { SELECT: ["event_id", "consumer", "error_type", "blocked_at"] },
    melp_ledger: { SELECT: ["event_id", "consumer"], INSERT: ["event_id", "consumer", "error_type"] },
  },
};

describe("catalog", () => {
  it("enables and forces row-level security on every outbox table", async () => {
    const result = await db.owner.query<{ relname: string; enabled: boolean; forced: boolean }>(
      `SELECT relname, relrowsecurity AS enabled, relforcerowsecurity AS forced FROM pg_class
        WHERE relname IN ('outbox_event', 'outbox_receipt', 'outbox_consumer_block') ORDER BY relname`,
    );
    expect(result.rows).toEqual([
      { relname: "outbox_consumer_block", enabled: true, forced: true },
      { relname: "outbox_event", enabled: true, forced: true },
      { relname: "outbox_receipt", enabled: true, forced: true },
    ]);
  });

  it("has exactly the expected columns", async () => {
    for (const [table, columns] of Object.entries(COLUMNS)) {
      const actual = await db.owner.query<{ column_name: string }>(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1",
        [table],
      );
      expect(actual.rows.map((r) => r.column_name).sort(), table).toEqual([...columns].sort());
    }
  });

  it("grants exactly the agreed privileges, cell by cell", async () => {
    const differences: string[] = [];
    for (const [table, columns] of Object.entries(COLUMNS)) {
      for (const role of ROLES) {
        for (const privilege of ["SELECT", "INSERT", "UPDATE"]) {
          for (const column of columns) {
            const expected = GRANTED[table]?.[role]?.[privilege]?.includes(column) ?? false;
            const actual = (
              await db.owner.query<{ ok: boolean }>("SELECT has_column_privilege($1, $2, $3, $4) AS ok", [
                role,
                table,
                column,
                privilege,
              ])
            ).rows[0]!.ok;
            if (actual !== expected)
              differences.push(`${role} / ${table} / ${column} / ${privilege}: expected ${expected}, got ${actual}`);
          }
        }
        for (const privilege of ["DELETE", "TRUNCATE"]) {
          const actual = (
            await db.owner.query<{ ok: boolean }>("SELECT has_table_privilege($1, $2, $3) AS ok", [
              role,
              table,
              privilege,
            ])
          ).rows[0]!.ok;
          if (actual) differences.push(`${role} / ${table} / ${privilege}: expected false, got true`);
        }
      }
    }
    expect(differences).toEqual([]);
  });
});
