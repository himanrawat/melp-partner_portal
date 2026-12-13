import { describe, expect, it } from "vitest";
import { ConfigError } from "../config/config.js";
import { loadWorkerConfig } from "./worker-config.js";

const base = {
  WORKER_DATABASE_URL: "postgresql://melp_worker:x@localhost:5432/melp",
  LEDGER_DATABASE_URL: "postgresql://melp_ledger:x@localhost:5432/melp",
  NOTIFY_DATABASE_URL: "postgresql://melp_notify:x@localhost:5432/melp",
  REDIS_URL: "redis://localhost:6379",
};

describe("loadWorkerConfig", () => {
  it("uses safe defaults whose timing budget fits inside the lease", () => {
    const config = loadWorkerConfig(base);
    expect(config.relay).toMatchObject({ leaseMs: 60_000, enqueueTimeoutMs: 5_000, batchSize: 20, maxAttempts: 12 });
    expect(
      config.relay.enqueueTimeoutMs + config.database.connectTimeoutMs + config.database.statementTimeoutMs + 5_000,
    ).toBeLessThan(config.relay.leaseMs);
    expect(config.redis.prefix).toBe("melp");
  });

  it("never reads the API's DATABASE_URL", () => {
    expect(() => loadWorkerConfig({ REDIS_URL: base.REDIS_URL, DATABASE_URL: base.WORKER_DATABASE_URL })).toThrow(
      /WORKER_DATABASE_URL/,
    );
  });

  it("refuses a lease that cannot cover enqueue, connection wait, statement and margin", () => {
    expect(() =>
      loadWorkerConfig({
        ...base,
        OUTBOX_LEASE_MS: "30000",
        OUTBOX_ENQUEUE_TIMEOUT_MS: "5000",
        WORKER_DATABASE_CONNECT_TIMEOUT_MS: "5000",
        WORKER_DATABASE_STATEMENT_TIMEOUT_MS: "15000",
      }),
    ).toThrow(/OUTBOX_LEASE_MS: must exceed .*\(30000 ms\)/);
  });

  it("refuses a backoff cap below its base and a queue prefix that could collide", () => {
    expect(() => loadWorkerConfig({ ...base, OUTBOX_BACKOFF_BASE_MS: "5000", OUTBOX_BACKOFF_MAX_MS: "1000" })).toThrow(
      ConfigError,
    );
    expect(() => loadWorkerConfig({ ...base, QUEUE_PREFIX: "bull:melp" })).toThrow(/QUEUE_PREFIX/);
  });
});
