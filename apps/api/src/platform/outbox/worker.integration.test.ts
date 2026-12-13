/**
 * The outbox worker (ADR 0006, step 4a-2) against real PostgreSQL and real
 * Redis, under the real logins: melp_app writes events, melp_worker relays
 * and repairs, melp_ledger consumes. Failure injection never stops the shared
 * Redis: a freezable TCP proxy simulates a hung Redis, port 1 an unreachable one.
 */
import "reflect-metadata";
import { randomUUID } from "node:crypto";
import net from "node:net";
import { defineOutboxEvent, defineOutboxRegistry } from "@melp/contracts";
import { createTestDatabase, inTransaction, type TestDatabase } from "@melp/db/testing";
import { sql } from "drizzle-orm";
import { Worker } from "bullmq";
import { Redis } from "ioredis";
import pg from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { createPool, Database } from "../database/database.js";
import { UnsafeDatabaseLoginError } from "../database/login-inspection.js";
import { createConsumerConnection, createProducerConnection } from "../queue/redis.js";
import type { WorkerConfig } from "../worker/worker-config.js";
import { assertWorkerLogin } from "../worker/worker-login.js";
import { WorkerRuntime } from "../worker/worker-runtime.js";
import { BlockedConsumerError, blockVerifier, ConsumerHost, PermanentConsumerError } from "./consumer-host.js";
import { OutboxQueues, type OutboxJob } from "./outbox-queues.js";
import { OutboxWriter } from "./outbox-writer.js";
import { ReceiptConsumer, type ConsumedEvent, type ConsumerTx } from "./receipt-consumer.js";
import { OutboxRelay, UNREGISTERED_TOPIC } from "./relay.js";
import { OutboxRepair } from "./repair.js";
import { WorkerSignals } from "./signals.js";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";
const CONSUMER = "ledger.test_effect";
const dealAccepted = defineOutboxEvent({
  topic: "deal.accepted",
  schemaVersion: 1,
  payload: z.object({ dealId: z.uuid() }),
});
const registry = defineOutboxRegistry([{ event: dealAccepted, consumers: [CONSUMER] }]);
const relayConfig: WorkerConfig["relay"] = {
  pollIntervalMs: 50,
  batchSize: 20,
  leaseMs: 30_000,
  enqueueTimeoutMs: 1_000,
  maxAttempts: 3,
  backoffBaseMs: 1_000,
  backoffMaxMs: 60_000,
};
const repairConfig: WorkerConfig["repair"] = { intervalMs: 50, afterMs: 0, recheckMs: 60_000, batchSize: 100 };
const jobOptions = { attempts: 2, backoffMs: 10 };
const settings = { poolMax: 4, statementTimeoutMs: 15_000, connectTimeoutMs: 2_000 };

let db: TestDatabase;
let orgA: string;
let accounts: [string, string];
let prefix: string;
let workerPool: pg.Pool;
let ledgerPool: pg.Pool;
let producer: Redis;
let queues: OutboxQueues;
let signals: WorkerSignals;
let relay: OutboxRelay;
let repair: OutboxRepair;
let effect: TestEffect;
const cleanups: Array<() => Promise<unknown>> = [];

/** The test consumer's one database effect: a balanced journal, unique per run (so duplicates would show). */
class TestEffect extends ReceiptConsumer<{ dealId: string }> {
  readonly name = CONSUMER;
  mode: "ok" | "transient-once" | "permanent" = "ok";
  applied = 0;

  protected async apply(tx: ConsumerTx, event: ConsumedEvent<{ dealId: string }>): Promise<void> {
    if (this.mode === "permanent") throw new PermanentConsumerError("BusinessRuleRejected");
    const journal = await tx.execute<{ id: string }>(
      sql`INSERT INTO journal_entry (source_event) VALUES (${`test:${event.id}:${randomUUID()}`}) RETURNING id`,
    );
    const id = journal.rows[0]!.id;
    await tx.execute(sql`INSERT INTO posting (journal_entry_id, account_id, currency, amount_minor)
      VALUES (${id}, ${accounts[0]}, 'USD', 100), (${id}, ${accounts[1]}, 'USD', -100)`);
    if (this.mode === "transient-once") {
      this.mode = "ok";
      throw new Error("simulated deadlock after the effect");
    }
    this.applied += 1;
  }
}

const journals = async (eventId: string) =>
  Number(
    (await db.owner.query("SELECT count(*) FROM journal_entry WHERE source_event LIKE $1", [`test:${eventId}:%`]))
      .rows[0].count,
  );
const receipts = async (eventId: string) =>
  Number((await db.owner.query("SELECT count(*) FROM outbox_receipt WHERE event_id = $1", [eventId])).rows[0].count);
const row = async (id: string) =>
  (
    await db.owner.query(
      `SELECT status, attempts, last_error_type, claim_token, claimed_until,
              next_attempt_at > now() AS backing_off, published_at IS NOT NULL AS published,
              next_receipt_check_at IS NOT NULL AS check_scheduled, receipts_complete_at IS NOT NULL AS complete
         FROM outbox_event WHERE id = $1`,
      [id],
    )
  ).rows[0];

/** Writes an event as the API does (melp_app); topic and version may be unregistered on purpose. */
async function writeEvent(topic = "deal.accepted", schemaVersion = 1, payload: unknown = { dealId: randomUUID() }) {
  const id = randomUUID();
  await inTransaction(db.app, { orgId: orgA, actorKind: "partner_member" }, (c) =>
    c.query(
      `INSERT INTO outbox_event (id, topic, schema_version, organization_id, payload) VALUES ($1, $2, $3, app_current_org(), $4)`,
      [id, topic, schemaVersion, JSON.stringify(payload)],
    ),
  );
  return id;
}

async function until(check: () => Promise<boolean>, timeoutMs = 10_000): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > end) throw new Error("condition not met in time");
    await new Promise((r) => setTimeout(r, 50));
  }
}

/** Runs the real BullMQ consumer until stop() is awaited. */
function startHost(consumer = effect) {
  const host = new ConsumerHost(
    [consumer],
    registry,
    () => createConsumerConnection(REDIS_URL),
    { prefix, concurrency: 2 },
    blockVerifier(workerPool),
  );
  host.start();
  return host;
}

/** A TCP proxy to the real Redis that can stop forwarding while keeping sockets open (a hung Redis). */
async function freezableRedis() {
  const state = { frozen: false };
  const sockets = new Set<net.Socket>();
  const server = net.createServer((client) => {
    const upstream = net.connect(
      new URL(REDIS_URL).port ? Number(new URL(REDIS_URL).port) : 6379,
      new URL(REDIS_URL).hostname,
    );
    sockets.add(client).add(upstream);
    client.on("data", (d) => void (state.frozen || upstream.write(d)));
    upstream.on("data", (d) => void (state.frozen || client.write(d)));
    for (const s of [client, upstream]) s.on("error", () => undefined);
    client.on("close", () => upstream.destroy());
    upstream.on("close", () => client.destroy());
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as net.AddressInfo).port;
  return {
    state,
    url: `redis://127.0.0.1:${port}`,
    close: () => {
      for (const s of sockets) s.destroy();
      return new Promise((r) => server.close(r));
    },
  };
}

beforeAll(async () => {
  db = await createTestDatabase();
  orgA = (
    await db.owner.query<{ id: string }>("INSERT INTO organization (name) VALUES ('Fictional Partner A') RETURNING id")
  ).rows[0]!.id;
  const acc = await db.owner.query<{ id: string }>(
    "INSERT INTO ledger_account (organization_id, currency, code) VALUES ($1, 'USD', 'test_a'), ($1, 'USD', 'test_b') RETURNING id",
    [orgA],
  );
  accounts = acc.rows.map((r) => r.id) as [string, string];
  prefix = `t${randomUUID().slice(0, 8)}`;
  workerPool = createPool({ url: db.urls.worker, ...settings }, "melp-worker");
  ledgerPool = new pg.Pool({ connectionString: db.urls.ledger, max: 4 });
  producer = createProducerConnection(REDIS_URL, relayConfig.enqueueTimeoutMs);
  producer.on("error", () => undefined);
  await until(async () => producer.status === "ready");
  queues = new OutboxQueues(producer, prefix, jobOptions);
  signals = new WorkerSignals(workerPool, queues, registry, 1_000);
  relay = new OutboxRelay(workerPool, queues, registry, relayConfig, repairConfig.afterMs, signals);
  repair = new OutboxRepair(workerPool, queues, registry, repairConfig, relayConfig.enqueueTimeoutMs, signals);
  effect = new TestEffect(ledgerPool, registry);
});

afterEach(async () => {
  effect.mode = "ok";
  while (cleanups.length > 0) await cleanups.pop()!();
});

afterAll(async () => {
  await queues
    ?.queue(CONSUMER)
    .obliterate({ force: true })
    .catch(() => undefined);
  await queues?.close();
  await producer?.quit();
  await workerPool?.end();
  await ledgerPool?.end();
  await db?.drop();
});

describe("end to end", () => {
  it("delivers an event written in a business transaction exactly once, then repair marks it complete", async () => {
    const database = new Database(createPool({ url: db.urls.app, ...settings }));
    cleanups.push(() => database.onApplicationShutdown());
    const writer = new OutboxWriter(registry);
    const id = await database.withTenant(
      { organizationId: orgA, userId: randomUUID(), actorKind: "partner_member" },
      (tx) => writer.write(tx, dealAccepted, { dealId: randomUUID() }),
    );

    expect(await relay.runOnce()).toMatchObject({ claimed: 1, published: 1, stale: 0 });
    expect(await row(id)).toMatchObject({
      status: "published",
      published: true,
      claim_token: null,
      check_scheduled: true,
    });
    const job = await queues.queue(CONSUMER).getJob(id);
    expect(job?.data).toEqual({ eventId: id, topic: "deal.accepted", schemaVersion: 1 });

    const host = startHost();
    cleanups.push(() => host.close());
    await until(async () => (await receipts(id)) === 1);
    expect(await journals(id)).toBe(1);

    expect(await repair.runOnce()).toMatchObject({ checked: 1, completed: 1, ensured: 0 });
    expect(await row(id)).toMatchObject({ complete: true });
  });

  it("claims each event once across concurrent relays", async () => {
    const ids = await Promise.all(Array.from({ length: 10 }, () => writeEvent()));
    const other = new OutboxRelay(workerPool, queues, registry, relayConfig, 0, signals);
    const [a, b] = await Promise.all([relay.runOnce(), other.runOnce()]);
    expect(a.claimed + b.claimed).toBe(10);
    for (const id of ids) expect((await row(id)).status).toBe("published");
  });
});

describe("relay", () => {
  it("blocks an unregistered topic and an incompatible version without enqueueing", async () => {
    const unknown = await writeEvent("deal.archived", 1, {});
    const newer = await writeEvent("deal.accepted", 2, { dealId: randomUUID() });
    await relay.runOnce();
    for (const id of [unknown, newer]) {
      expect(await row(id)).toMatchObject({
        status: "blocked",
        last_error_type: UNREGISTERED_TOPIC,
        attempts: 1,
        claim_token: null,
      });
      expect(await queues.queue(CONSUMER).getJob(id)).toBeUndefined();
    }
  });

  it("discards a stale outcome: the claim expired and another relay re-claimed the event", async () => {
    const id = await writeEvent();
    /** A relay whose enqueue waits until released, so outcomes can be ordered. */
    const gated = () => {
      let release!: () => void;
      let entered!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      const inAdd = new Promise<void>((r) => (entered = r));
      class GatedQueues extends OutboxQueues {
        override async add(consumer: string, job: OutboxJob) {
          entered();
          await gate;
          return super.add(consumer, job);
        }
      }
      const gatedRelay = new OutboxRelay(
        workerPool,
        new GatedQueues(producer, prefix, jobOptions),
        registry,
        { ...relayConfig, enqueueTimeoutMs: 10_000 },
        0,
        signals,
      );
      return { relay: gatedRelay, release, inAdd };
    };
    const a = gated();
    const first = a.relay.runOnce();
    await a.inAdd;

    // The lease length really is OUTBOX_LEASE_MS (milliseconds, not seconds).
    const lease = await db.owner.query<{ s: number }>(
      "SELECT extract(epoch FROM claimed_until - now())::float8 AS s FROM outbox_event WHERE id = $1",
      [id],
    );
    expect(lease.rows[0]!.s).toBeGreaterThan(25);
    expect(lease.rows[0]!.s).toBeLessThanOrEqual(30);

    // A's lease expires; B claims the event and is still enqueueing it.
    await db.owner.query("UPDATE outbox_event SET claimed_until = now() - interval '1 second' WHERE id = $1", [id]);
    const tokenA = (await db.owner.query("SELECT claim_token FROM outbox_event WHERE id = $1", [id])).rows[0]
      .claim_token;
    const b = gated();
    const second = b.relay.runOnce();
    await b.inAdd;
    const tokenB = (await db.owner.query("SELECT claim_token FROM outbox_event WHERE id = $1", [id])).rows[0]
      .claim_token;
    expect(tokenB).not.toBe(tokenA);

    // A finishes first, while the row is still pending under B's claim: A's outcome is discarded.
    const before = signals.staleOutcomes;
    a.release();
    expect(await first).toMatchObject({ claimed: 1, stale: 1 });
    expect(signals.staleOutcomes).toBe(before + 1);
    expect(await row(id)).toMatchObject({ status: "pending", claim_token: tokenB });

    b.release();
    expect(await second).toMatchObject({ claimed: 1, published: 1, stale: 0 });
    expect(await row(id)).toMatchObject({ status: "published", attempts: 0 });
  });

  it("Redis hung during enqueue: gives up at the deadline, holds no lock meanwhile, and backs off", async () => {
    const proxy = await freezableRedis();
    cleanups.push(proxy.close);
    const hungProducer = createProducerConnection(proxy.url, 1_000);
    hungProducer.on("error", () => undefined);
    cleanups.push(async () => hungProducer.disconnect());
    await until(async () => hungProducer.status === "ready");
    const hungQueues = new OutboxQueues(hungProducer, prefix, jobOptions);
    const hungRelay = new OutboxRelay(workerPool, hungQueues, registry, relayConfig, 0, signals);
    const id = await writeEvent();
    proxy.state.frozen = true;
    expect(hungProducer.status).toBe("ready"); // a hang is invisible to the readiness check

    const started = Date.now();
    const running = hungRelay.runOnce();
    await new Promise((r) => setTimeout(r, 300));
    // While the relay waits on Redis: no open transaction, and the row is not locked.
    const open = await db.owner.query(
      "SELECT 1 FROM pg_stat_activity WHERE usename = 'melp_worker' AND datname = current_database() AND state LIKE 'idle in transaction%'",
    );
    expect(open.rowCount).toBe(0);
    await inTransaction(db.owner, {}, (c) =>
      c.query("SELECT id FROM outbox_event WHERE id = $1 FOR UPDATE NOWAIT", [id]),
    );

    expect(await running).toMatchObject({ claimed: 1, failed: 1 });
    expect(Date.now() - started).toBeLessThan(2_500);
    expect(await row(id)).toMatchObject({
      status: "pending",
      attempts: 1,
      last_error_type: "EnqueueTimeoutError",
      backing_off: true,
      claim_token: null,
    });
  });

  it("Redis unreachable: claims nothing, so no attempt is spent", async () => {
    const dead = createProducerConnection("redis://127.0.0.1:1", 500);
    dead.on("error", () => undefined);
    cleanups.push(async () => dead.disconnect());
    const deadRelay = new OutboxRelay(
      workerPool,
      new OutboxQueues(dead, prefix, jobOptions),
      registry,
      relayConfig,
      0,
      signals,
    );
    const id = await writeEvent();
    expect(await deadRelay.runOnce()).toMatchObject({ skipped: true, claimed: 0 });
    expect(await row(id)).toMatchObject({ status: "pending", attempts: 0 });
    await relay.runOnce(); // leave nothing due for later tests
  });

  it("blocks an event after the maximum attempts", async () => {
    class FailingQueues extends OutboxQueues {
      override async add(): Promise<void> {
        throw new Error("redis said no");
      }
    }
    const failing = new OutboxRelay(
      workerPool,
      new FailingQueues(producer, prefix, jobOptions),
      registry,
      relayConfig,
      0,
      signals,
    );
    const id = await writeEvent();
    for (let i = 0; i < relayConfig.maxAttempts; i += 1) {
      await db.owner.query("UPDATE outbox_event SET next_attempt_at = now() WHERE id = $1", [id]);
      await failing.runOnce();
    }
    expect(await row(id)).toMatchObject({ status: "blocked", attempts: 3, last_error_type: "EnqueueFailedError" });
  });
});

describe("repair", () => {
  it("recreates a job lost from Redis after publication; the effect happens once", async () => {
    const id = await writeEvent();
    await relay.runOnce();
    await queues.queue(CONSUMER).remove(id); // Redis lost it
    expect(await repair.runOnce()).toMatchObject({ ensured: 1 });
    expect(await (await queues.queue(CONSUMER).getJob(id))?.getState()).toBe("waiting");

    const host = startHost();
    cleanups.push(() => host.close());
    await until(async () => (await receipts(id)) === 1);
    expect(await journals(id)).toBe(1);
  });

  it("re-runs a completed, retained job whose receipt is missing", async () => {
    const id = await writeEvent();
    await relay.runOnce();
    // A consumer that completes without leaving a receipt (e.g. receipts restored from an older backup).
    const noop = new Worker(CONSUMER, async () => undefined, {
      connection: createConsumerConnection(REDIS_URL),
      prefix,
    });
    await until(async () => (await (await queues.queue(CONSUMER).getJob(id))?.getState()) === "completed");
    await noop.close();
    expect(await receipts(id)).toBe(0);

    await db.owner.query("UPDATE outbox_event SET next_receipt_check_at = now() WHERE id = $1", [id]);
    expect(await repair.runOnce()).toMatchObject({ ensured: 1 });
    const host = startHost();
    cleanups.push(() => host.close());
    await until(async () => (await receipts(id)) === 1);
    expect(await journals(id)).toBe(1);
  });

  it("does not re-drive a permanent consumer failure, and reports it", async () => {
    const id = await writeEvent();
    await relay.runOnce();
    effect.mode = "permanent";
    const host = startHost();
    cleanups.push(() => host.close());
    await until(async () => (await (await queues.queue(CONSUMER).getJob(id))?.getState()) === "failed");
    const block = await db.owner.query("SELECT consumer, error_type FROM outbox_consumer_block WHERE event_id = $1", [
      id,
    ]);
    expect(block.rows).toEqual([{ consumer: CONSUMER, error_type: "BusinessRuleRejected" }]);
    expect(await receipts(id)).toBe(0);
    expect(await journals(id)).toBe(0);

    await db.owner.query("UPDATE outbox_event SET next_receipt_check_at = now() WHERE id = $1", [id]);
    expect(await repair.runOnce()).toMatchObject({ checked: 1, ensured: 0, completed: 0 });
    expect(await (await queues.queue(CONSUMER).getJob(id))?.getState()).toBe("failed");

    const fresh = new WorkerSignals(workerPool, queues, registry, 1_000);
    const progress = await fresh.progress();
    expect(progress.receipts.consumerBlocked).toBeGreaterThanOrEqual(1);
    expect(progress.queues[CONSUMER]).toMatchObject({ failed: expect.any(Number) });
    expect(JSON.stringify(progress)).not.toContain(id);
  });

  it("re-drives a job that failed only after exhausting transient retries", async () => {
    const id = await writeEvent();
    await relay.runOnce();
    const failing = new Worker(
      CONSUMER,
      async () => {
        throw new Error("transient");
      },
      {
        connection: createConsumerConnection(REDIS_URL),
        prefix,
      },
    );
    await until(async () => (await (await queues.queue(CONSUMER).getJob(id))?.getState()) === "failed");
    await failing.close();
    await db.owner.query("UPDATE outbox_event SET next_receipt_check_at = now() WHERE id = $1", [id]);
    expect(await repair.runOnce()).toMatchObject({ ensured: 1 });
    const host = startHost();
    cleanups.push(() => host.close());
    await until(async () => (await receipts(id)) === 1);
    expect(await journals(id)).toBe(1);
  });

  it("only re-checks a bounded page per cycle", async () => {
    const small = new OutboxRepair(workerPool, queues, registry, { ...repairConfig, batchSize: 2 }, 1_000, signals);
    const ids = await Promise.all([writeEvent(), writeEvent(), writeEvent()]);
    await relay.runOnce();
    for (const id of ids)
      await db.owner.query("UPDATE outbox_event SET next_receipt_check_at = now() - interval '1 hour' WHERE id = $1", [
        id,
      ]);
    expect((await small.runOnce()).checked).toBe(2);
    expect((await small.runOnce()).checked).toBeLessThanOrEqual(2);
    await queues.queue(CONSUMER).drain();
  });
});

describe("receipt consumer (melp_ledger)", () => {
  it("applies the effect once when the same event runs twice at the same time", async () => {
    const id = await writeEvent();
    const outcomes = await Promise.all([effect.run(id), effect.run(id)]);
    expect(outcomes.sort()).toEqual(["duplicate", "handled"]);
    expect(await journals(id)).toBe(1);
    expect(await effect.run(id)).toBe("duplicate"); // a replay of a removed job
    expect(await journals(id)).toBe(1);
  });

  it("rolls the receipt back with a failed effect, so the retry applies it once", async () => {
    const id = await writeEvent();
    effect.mode = "transient-once";
    await expect(effect.run(id)).rejects.toThrow("simulated deadlock");
    expect(await receipts(id)).toBe(0);
    expect(await journals(id)).toBe(0);
    expect(await effect.run(id)).toBe("handled");
    expect(await journals(id)).toBe(1);
  });

  it("blocks an event whose payload no longer matches its schema", async () => {
    const id = await writeEvent("deal.accepted", 1, { dealId: "not-a-uuid" });
    await expect(effect.run(id)).rejects.toBeInstanceOf(BlockedConsumerError);
    const block = await db.owner.query("SELECT error_type FROM outbox_consumer_block WHERE event_id = $1", [id]);
    expect(block.rows).toEqual([{ error_type: "InvalidPayload" }]);
    expect(await receipts(id)).toBe(0);
  });
});

describe("worker login check refuses privilege drift (Codex 4a-2 v1)", () => {
  it("refuses membership in any role, even one it does not inherit but can SET ROLE to", async () => {
    const role = `t_partner_${randomUUID().slice(0, 8)}`;
    await db.owner.query(`CREATE ROLE ${role} NOLOGIN`);
    await db.owner.query(`GRANT SELECT ON organization TO ${role}`);
    await db.owner.query(`GRANT ${role} TO melp_worker WITH INHERIT FALSE, SET TRUE`);
    try {
      await expect(assertWorkerLogin(workerPool)).rejects.toThrow(new RegExp(`belongs to role "${role}"`));
    } finally {
      await db.owner.query(`REVOKE ${role} FROM melp_worker`);
      await db.owner.query(`DROP OWNED BY ${role}`);
      await db.owner.query(`DROP ROLE ${role}`);
    }
  });

  it("refuses an UPDATE or SELECT grant on an outbox column outside the relay's allowlist", async () => {
    for (const grant of ["UPDATE (payload)", "UPDATE (topic)", "SELECT (organization_id)"]) {
      await db.owner.query(`GRANT ${grant} ON outbox_event TO melp_worker`);
      try {
        await expect(assertWorkerLogin(workerPool)).rejects.toThrow(/outbox_event\.(payload|topic|organization_id)/);
      } finally {
        await db.owner.query(`REVOKE ${grant} ON outbox_event FROM melp_worker`);
      }
    }
    await expect(assertWorkerLogin(workerPool)).resolves.toBeUndefined();
  });
});

describe("permanent failures (Codex 4a-2 v1)", () => {
  it("keeps retrying when the durable block cannot be written", async () => {
    const id = await writeEvent();
    effect.mode = "permanent";
    await db.owner.query("REVOKE INSERT ON outbox_consumer_block FROM melp_ledger");
    try {
      const error = await effect.run(id).catch((e: unknown) => e);
      expect(error).not.toBeInstanceOf(BlockedConsumerError);
      expect((await db.owner.query("SELECT 1 FROM outbox_consumer_block WHERE event_id = $1", [id])).rowCount).toBe(0);
    } finally {
      await db.owner.query("GRANT INSERT (event_id, consumer, error_type) ON outbox_consumer_block TO melp_ledger");
    }
    const blocked = await effect.run(id).catch((e: unknown) => e);
    expect(blocked).toBeInstanceOf(BlockedConsumerError);
  });

  it("repairs an event published long before any former lookback window", async () => {
    const id = await writeEvent();
    await relay.runOnce();
    await queues.queue(CONSUMER).remove(id);
    await db.owner.query(
      "UPDATE outbox_event SET published_at = now() - interval '400 days', occurred_at = now() - interval '400 days', next_receipt_check_at = now() WHERE id = $1",
      [id],
    );
    expect(await repair.runOnce()).toMatchObject({ ensured: 1 });
    const host = startHost();
    cleanups.push(() => host.close());
    await until(async () => (await receipts(id)) === 1);
    expect(await journals(id)).toBe(1);
  });

  it("never closes the pool under a handler that is still running at shutdown", async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let started!: () => void;
    const running = new Promise<void>((r) => (started = r));
    const hung = {
      name: CONSUMER,
      process: async () => {
        started();
        await held;
      },
    };
    const pool = createPool({ url: db.urls.worker, ...settings }, "melp-worker");
    const own = createProducerConnection(REDIS_URL, 1_000);
    own.on("error", () => undefined);
    const ownQueues = new OutboxQueues(own, prefix, jobOptions);
    const ownSignals = new WorkerSignals(pool, ownQueues, registry, 1_000);
    const runtime = new WorkerRuntime({
      config: {
        env: "test",
        logFormat: "json",
        database: { url: db.urls.worker, poolMax: 2, statementTimeoutMs: 15_000, connectTimeoutMs: 2_000 },
        ledgerDatabaseUrl: db.urls.ledger,
        notifyDatabaseUrl: db.urls.notify,
        redis: { url: REDIS_URL, prefix },
        relay: relayConfig,
        repair: repairConfig,
        consumers: { ...jobOptions, concurrency: 1 },
        health: { host: "127.0.0.1", port: 0 },
        shutdownTimeoutMs: 1_000,
      },
      pool,
      producer: own,
      queues: ownQueues,
      signals: ownSignals,
      relay: new OutboxRelay(pool, ownQueues, registry, relayConfig, 0, ownSignals),
      repair: new OutboxRepair(pool, ownQueues, registry, repairConfig, 1_000, ownSignals),
      consumers: new ConsumerHost(
        [hung],
        registry,
        () => createConsumerConnection(REDIS_URL),
        { prefix, concurrency: 1 },
        blockVerifier(workerPool),
      ),
    });
    await runtime.start();
    await writeEvent();
    await running;
    const stopping = runtime.stop();
    await new Promise((r) => setTimeout(r, 500));
    expect(pool.ended).toBe(false); // still waiting for the handler; worker.ts's deadline exits instead
    release();
    await stopping;
    expect(pool.ended).toBe(true);
  });
});

describe("worker process", () => {
  it("starts only as a login with exactly the relay's capabilities", async () => {
    await expect(assertWorkerLogin(workerPool)).resolves.toBeUndefined();
    await expect(assertWorkerLogin(db.app)).rejects.toThrow(/has (INSERT|SELECT) on /);
    await expect(assertWorkerLogin(db.ledger)).rejects.toThrow(/can change ledger tables/);
    await expect(assertWorkerLogin(db.owner)).rejects.toThrow(UnsafeDatabaseLoginError);
  });

  it("serves live, ready and progress, then reports not ready while stopping", async () => {
    const pool = createPool({ url: db.urls.worker, ...settings }, "melp-worker");
    const own = createProducerConnection(REDIS_URL, 1_000);
    own.on("error", () => undefined);
    const ownQueues = new OutboxQueues(own, prefix, jobOptions);
    const ownSignals = new WorkerSignals(pool, ownQueues, registry, 1_000);
    const config = {
      env: "test",
      logFormat: "json",
      database: { url: db.urls.worker, poolMax: 2, statementTimeoutMs: 15_000, connectTimeoutMs: 2_000 },
      ledgerDatabaseUrl: db.urls.ledger,
      notifyDatabaseUrl: db.urls.notify,
      redis: { url: REDIS_URL, prefix },
      relay: relayConfig,
      repair: repairConfig,
      consumers: { ...jobOptions, concurrency: 1 },
      health: { host: "127.0.0.1", port: 0 },
      shutdownTimeoutMs: 5_000,
    } satisfies WorkerConfig;
    const runtime = new WorkerRuntime({
      config,
      pool,
      producer: own,
      queues: ownQueues,
      signals: ownSignals,
      relay: new OutboxRelay(pool, ownQueues, registry, relayConfig, 0, ownSignals),
      repair: new OutboxRepair(pool, ownQueues, registry, repairConfig, 1_000, ownSignals),
      consumers: new ConsumerHost(
        [effect],
        registry,
        () => createConsumerConnection(REDIS_URL),
        { prefix, concurrency: 1 },
        blockVerifier(workerPool),
      ),
    });
    await runtime.start();
    const url = (path: string) => `http://127.0.0.1:${runtime.healthPort}${path}`;
    try {
      expect((await fetch(url("/health/live"))).status).toBe(200);
      const ready = await fetch(url("/health/ready"));
      expect(ready.status).toBe(200);
      expect(await ready.json()).toEqual({ status: "ok", checks: { database: "ok", redis: "ok" } });
      const progress = await (await fetch(url("/health/progress"))).json();
      expect(progress).toMatchObject({ outbox: { dueCount: expect.any(Number) }, counters: expect.any(Object) });
      const metrics = await fetch(url("/metrics"));
      expect(metrics.status).toBe(200);
      expect(await metrics.text()).toContain("melp_outbox_due ");

      // The running worker delivers an event on its own.
      const id = await writeEvent();
      await until(async () => (await receipts(id)) === 1);
    } finally {
      const stopping = runtime.stop();
      expect((await runtime.ready()).ok).toBe(false);
      await stopping;
    }
  });
});
