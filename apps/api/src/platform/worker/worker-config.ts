import { z } from "zod";
import { ConfigError } from "../config/config.js";

/**
 * The worker's own environment (ADR 0006): it never reads the API's
 * DATABASE_URL. Numbers here are operational tuning, not business values.
 */
const int = (min: number, max: number, fallback: number) => z.coerce.number().int().min(min).max(max).default(fallback);

/** Safety margin inside the lease for scheduling and network jitter. */
export const LEASE_MARGIN_MS = 5_000;

const WorkerEnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    LOG_FORMAT: z.enum(["json", "pretty"]).optional(),
    /** melp_worker: reads relay columns only; no partner data, no money. Checked at startup. */
    WORKER_DATABASE_URL: z.string().url(),
    /** melp_ledger: the only login allowed to post journal rows. */
    LEDGER_DATABASE_URL: z.string().url(),
    /** melp_notify: the notifications consumers' login, Action Center items only. */
    NOTIFY_DATABASE_URL: z.string().url(),
    WORKER_DATABASE_POOL_MAX: int(1, 50, 5),
    WORKER_DATABASE_STATEMENT_TIMEOUT_MS: int(100, 600_000, 15_000),
    WORKER_DATABASE_CONNECT_TIMEOUT_MS: int(100, 60_000, 5_000),
    REDIS_URL: z.string().url(),
    /** Namespaces every BullMQ key; tests use their own. */
    QUEUE_PREFIX: z
      .string()
      .regex(/^[a-z][a-z0-9_-]{0,30}$/)
      .default("melp"),
    OUTBOX_POLL_INTERVAL_MS: int(50, 60_000, 500),
    OUTBOX_BATCH_SIZE: int(1, 500, 20),
    OUTBOX_LEASE_MS: int(1_000, 3_600_000, 60_000),
    OUTBOX_ENQUEUE_TIMEOUT_MS: int(100, 60_000, 5_000),
    OUTBOX_MAX_ATTEMPTS: int(1, 100, 12),
    OUTBOX_BACKOFF_BASE_MS: int(10, 3_600_000, 1_000),
    OUTBOX_BACKOFF_MAX_MS: int(10, 86_400_000, 300_000),
    OUTBOX_REPAIR_INTERVAL_MS: int(100, 3_600_000, 60_000),
    /** A published event's receipts are first checked this long after publishing. */
    OUTBOX_REPAIR_AFTER_MS: int(0, 86_400_000, 300_000),
    /** How long until an event still awaiting a receipt is checked again. */
    OUTBOX_REPAIR_RECHECK_MS: int(100, 86_400_000, 300_000),
    OUTBOX_REPAIR_BATCH_SIZE: int(1, 1_000, 100),
    CONSUMER_JOB_ATTEMPTS: int(1, 100, 8),
    CONSUMER_BACKOFF_MS: int(10, 3_600_000, 2_000),
    CONSUMER_CONCURRENCY: int(1, 100, 5),
    /** Internal only: infrastructure must not expose it publicly. */
    WORKER_HEALTH_HOST: z.string().default("0.0.0.0"),
    WORKER_HEALTH_PORT: int(0, 65_535, 3003),
    /** Hard exit deadline after SIGTERM; the supervisor's grace period must be longer. */
    WORKER_SHUTDOWN_TIMEOUT_MS: int(1_000, 600_000, 25_000),
  })
  .superRefine((e, ctx) => {
    const budget =
      e.OUTBOX_ENQUEUE_TIMEOUT_MS +
      e.WORKER_DATABASE_CONNECT_TIMEOUT_MS +
      e.WORKER_DATABASE_STATEMENT_TIMEOUT_MS +
      LEASE_MARGIN_MS;
    if (budget >= e.OUTBOX_LEASE_MS) {
      ctx.addIssue({
        code: "custom",
        path: ["OUTBOX_LEASE_MS"],
        message:
          `must exceed enqueue timeout + database connect timeout + statement timeout + ${LEASE_MARGIN_MS} ms (${budget} ms), ` +
          "so a batch's outcomes are written before its claims expire",
      });
    }
    if (e.OUTBOX_BACKOFF_MAX_MS < e.OUTBOX_BACKOFF_BASE_MS) {
      ctx.addIssue({
        code: "custom",
        path: ["OUTBOX_BACKOFF_MAX_MS"],
        message: "must be at least OUTBOX_BACKOFF_BASE_MS",
      });
    }
  });

export interface WorkerConfig {
  readonly env: "development" | "test" | "production";
  readonly logFormat: "json" | "pretty";
  readonly database: {
    readonly url: string;
    readonly poolMax: number;
    readonly statementTimeoutMs: number;
    readonly connectTimeoutMs: number;
  };
  readonly ledgerDatabaseUrl: string;
  readonly notifyDatabaseUrl: string;
  readonly redis: { readonly url: string; readonly prefix: string };
  readonly relay: {
    readonly pollIntervalMs: number;
    readonly batchSize: number;
    readonly leaseMs: number;
    readonly enqueueTimeoutMs: number;
    readonly maxAttempts: number;
    readonly backoffBaseMs: number;
    readonly backoffMaxMs: number;
  };
  readonly repair: {
    readonly intervalMs: number;
    readonly afterMs: number;
    readonly recheckMs: number;
    readonly batchSize: number;
  };
  readonly consumers: { readonly attempts: number; readonly backoffMs: number; readonly concurrency: number };
  readonly health: { readonly host: string; readonly port: number };
  readonly shutdownTimeoutMs: number;
}

export const WORKER_CONFIG = Symbol("WORKER_CONFIG");

export function loadWorkerConfig(env: Record<string, string | undefined>): WorkerConfig {
  const parsed = WorkerEnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`));
  }
  const e = parsed.data;
  return Object.freeze({
    env: e.NODE_ENV,
    logFormat: e.LOG_FORMAT ?? (e.NODE_ENV === "production" ? "json" : "pretty"),
    database: Object.freeze({
      url: e.WORKER_DATABASE_URL,
      poolMax: e.WORKER_DATABASE_POOL_MAX,
      statementTimeoutMs: e.WORKER_DATABASE_STATEMENT_TIMEOUT_MS,
      connectTimeoutMs: e.WORKER_DATABASE_CONNECT_TIMEOUT_MS,
    }),
    ledgerDatabaseUrl: e.LEDGER_DATABASE_URL,
    notifyDatabaseUrl: e.NOTIFY_DATABASE_URL,
    redis: Object.freeze({ url: e.REDIS_URL, prefix: e.QUEUE_PREFIX }),
    relay: Object.freeze({
      pollIntervalMs: e.OUTBOX_POLL_INTERVAL_MS,
      batchSize: e.OUTBOX_BATCH_SIZE,
      leaseMs: e.OUTBOX_LEASE_MS,
      enqueueTimeoutMs: e.OUTBOX_ENQUEUE_TIMEOUT_MS,
      maxAttempts: e.OUTBOX_MAX_ATTEMPTS,
      backoffBaseMs: e.OUTBOX_BACKOFF_BASE_MS,
      backoffMaxMs: e.OUTBOX_BACKOFF_MAX_MS,
    }),
    repair: Object.freeze({
      intervalMs: e.OUTBOX_REPAIR_INTERVAL_MS,
      afterMs: e.OUTBOX_REPAIR_AFTER_MS,
      recheckMs: e.OUTBOX_REPAIR_RECHECK_MS,
      batchSize: e.OUTBOX_REPAIR_BATCH_SIZE,
    }),
    consumers: Object.freeze({
      attempts: e.CONSUMER_JOB_ATTEMPTS,
      backoffMs: e.CONSUMER_BACKOFF_MS,
      concurrency: e.CONSUMER_CONCURRENCY,
    }),
    health: Object.freeze({ host: e.WORKER_HEALTH_HOST, port: e.WORKER_HEALTH_PORT }),
    shutdownTimeoutMs: e.WORKER_SHUTDOWN_TIMEOUT_MS,
  });
}
