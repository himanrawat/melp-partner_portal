import { outboxEventKey, type OutboxRegistry } from "@melp/contracts";
import type pg from "pg";
import type { OutboxQueues } from "./outbox-queues.js";

/** How long a computed progress report is reused. */
export const PROGRESS_CACHE_MS = 15_000;

export interface QueueCounts {
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
}

/** The worker's progress report (ADR 0006): counts and ages only, never ids, payloads or messages. */
export interface WorkerProgress {
  computedAt: string;
  heartbeatAgeMs: { relay: number | null; repair: number | null };
  outbox: { dueCount: number; oldestDueAgeSeconds: number | null; blockedCount: number };
  receipts: {
    awaiting: number;
    oldestAwaitingAgeSeconds: number | null;
    unregisteredAwaiting: number;
    consumerBlocked: number;
    oldestConsumerBlockedAgeSeconds: number | null;
  };
  counters: { enqueueFailures: number; staleOutcomes: number; repairEnqueued: number; repairErrors: number };
  queues: Record<string, QueueCounts | "unavailable">;
}

/**
 * Liveness heartbeats, counters since start, and the progress report. The
 * heartbeat proves a loop runs; aging due work, failed jobs and receipt lag
 * prove it makes progress. Exporting these as metrics is the Phase 0
 * observability item.
 */
export class WorkerSignals {
  enqueueFailures = 0;
  staleOutcomes = 0;
  repairEnqueued = 0;
  repairErrors = 0;
  relayHeartbeat: number | null = null;
  repairHeartbeat: number | null = null;

  private cached: { at: number; value: WorkerProgress } | undefined;
  private inflight: Promise<WorkerProgress> | undefined;

  constructor(
    private readonly pool: pg.Pool,
    private readonly queues: OutboxQueues,
    private readonly registry: OutboxRegistry,
    private readonly queueTimeoutMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  heartbeatAge(which: "relay" | "repair"): number | null {
    const at = which === "relay" ? this.relayHeartbeat : this.repairHeartbeat;
    return at === null ? null : this.now() - at;
  }

  /** Cached for PROGRESS_CACHE_MS; concurrent callers share one computation. */
  async progress(): Promise<WorkerProgress> {
    if (this.cached && this.now() - this.cached.at < PROGRESS_CACHE_MS) return this.cached.value;
    this.inflight ??= this.compute().finally(() => {
      this.inflight = undefined;
    });
    const value = await this.inflight;
    this.cached = { at: this.now(), value };
    return value;
  }

  private async compute(): Promise<WorkerProgress> {
    const [pending, blocked, awaiting, consumerBlocked, queues] = await Promise.all([
      this.pool.query<{ due: number; oldest: number | null }>(
        `SELECT count(*)::int AS due, extract(epoch FROM now() - min(next_attempt_at))::float8 AS oldest
           FROM outbox_event WHERE status = 'pending' AND next_attempt_at <= now()`,
      ),
      this.pool.query<{ count: number }>("SELECT count(*)::int AS count FROM outbox_event WHERE status = 'blocked'"),
      this.pool.query<{ topic: string; schema_version: number; count: number; oldest: number | null }>(
        `SELECT topic, schema_version, count(*)::int AS count,
                extract(epoch FROM now() - min(published_at))::float8 AS oldest
           FROM outbox_event WHERE status = 'published' AND receipts_complete_at IS NULL
          GROUP BY topic, schema_version`,
      ),
      this.pool.query<{ count: number; oldest: number | null }>(
        `SELECT count(*)::int AS count, extract(epoch FROM now() - min(blocked_at))::float8 AS oldest
           FROM outbox_consumer_block`,
      ),
      this.queueCounts(),
    ]);
    const groups = awaiting.rows;
    const ages = groups.map((g) => g.oldest).filter((a): a is number => a !== null);
    return {
      computedAt: new Date(this.now()).toISOString(),
      heartbeatAgeMs: { relay: this.heartbeatAge("relay"), repair: this.heartbeatAge("repair") },
      outbox: {
        dueCount: pending.rows[0]!.due,
        oldestDueAgeSeconds: pending.rows[0]!.oldest,
        blockedCount: blocked.rows[0]!.count,
      },
      receipts: {
        awaiting: groups.reduce((sum, g) => sum + g.count, 0),
        oldestAwaitingAgeSeconds: ages.length > 0 ? Math.max(...ages) : null,
        unregisteredAwaiting: groups
          .filter((g) => !this.registry[outboxEventKey({ topic: g.topic, schemaVersion: g.schema_version })])
          .reduce((sum, g) => sum + g.count, 0),
        consumerBlocked: consumerBlocked.rows[0]!.count,
        oldestConsumerBlockedAgeSeconds: consumerBlocked.rows[0]!.oldest,
      },
      counters: {
        enqueueFailures: this.enqueueFailures,
        staleOutcomes: this.staleOutcomes,
        repairEnqueued: this.repairEnqueued,
        repairErrors: this.repairErrors,
      },
      queues,
    };
  }

  private async queueCounts(): Promise<WorkerProgress["queues"]> {
    const consumers = [...new Set(Object.values(this.registry).flatMap((r) => r.consumers))];
    const entries = await Promise.all(
      consumers.map(async (consumer): Promise<[string, QueueCounts | "unavailable"]> => {
        let timer: NodeJS.Timeout | undefined;
        try {
          const counts = await Promise.race([
            this.queues.queue(consumer).getJobCounts("waiting", "active", "delayed", "failed", "prioritized"),
            new Promise<never>((_, reject) => {
              timer = setTimeout(() => reject(new Error("timeout")), this.queueTimeoutMs);
            }),
          ]);
          return [
            consumer,
            {
              waiting: (counts.waiting ?? 0) + (counts.prioritized ?? 0),
              active: counts.active ?? 0,
              delayed: counts.delayed ?? 0,
              failed: counts.failed ?? 0,
            },
          ];
        } catch {
          return [consumer, "unavailable"];
        } finally {
          clearTimeout(timer);
        }
      }),
    );
    return Object.fromEntries(entries);
  }
}
