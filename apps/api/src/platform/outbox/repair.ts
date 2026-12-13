import { Logger } from "@nestjs/common";
import { outboxEventKey, type OutboxRegistry } from "@melp/contracts";
import type pg from "pg";
import type { WorkerConfig } from "../worker/worker-config.js";
import { type OutboxQueues, withDeadline } from "./outbox-queues.js";
import { errorType } from "./relay.js";
import type { WorkerSignals } from "./signals.js";

interface PageRow {
  id: string;
  topic: string;
  schema_version: number;
}

interface PairRow {
  id: string;
  consumer: string;
  has_receipt: boolean;
  blocked: boolean;
}

export interface RepairResult {
  checked: number;
  completed: number;
  ensured: number;
  unregistered: number;
  errors: number;
}

/** Job states that will still run: leave these alone. */
const RUNNABLE = new Set(["waiting", "active", "delayed", "prioritized", "waiting-children"]);

/**
 * Recovers jobs lost from Redis (ADR 0006 and its amendment). Each cycle
 * claims a bounded page of published events whose receipts are due for a
 * check, so its work never grows with history. For each event it:
 * - marks it complete when every declared consumer has a receipt;
 * - otherwise ensures a runnable job for each consumer missing a receipt,
 *   unless that pair is durably blocked (a permanent consumer failure).
 * Runs as melp_worker; it reads receipts but never writes them.
 */
export class OutboxRepair {
  private readonly logger = new Logger(OutboxRepair.name);

  constructor(
    private readonly pool: pg.Pool,
    private readonly queues: OutboxQueues,
    private readonly registry: OutboxRegistry,
    private readonly config: WorkerConfig["repair"],
    private readonly enqueueTimeoutMs: number,
    private readonly signals: WorkerSignals,
  ) {}

  async runOnce(): Promise<RepairResult> {
    const page = await this.claimPage();
    const result: RepairResult = { checked: page.length, completed: 0, ensured: 0, unregistered: 0, errors: 0 };
    if (page.length === 0) return this.record(result);

    const declared = page.flatMap((row) => {
      const registration = this.registry[outboxEventKey({ topic: row.topic, schemaVersion: row.schema_version })];
      return registration ? registration.consumers.map((consumer) => ({ row, consumer })) : [];
    });
    result.unregistered = page.filter(
      (row) => !this.registry[outboxEventKey({ topic: row.topic, schemaVersion: row.schema_version })],
    ).length;

    const pairs = await this.pairs(
      declared.map((d) => d.row.id),
      declared.map((d) => d.consumer),
    );
    const byEvent = new Map<string, PairRow[]>();
    for (const pair of pairs) byEvent.set(pair.id, [...(byEvent.get(pair.id) ?? []), pair]);

    const complete = [...byEvent].filter(([, list]) => list.every((p) => p.has_receipt)).map(([id]) => id);
    if (complete.length > 0) {
      const marked = await this.pool.query(
        `UPDATE outbox_event SET receipts_complete_at = now()
          WHERE id = ANY($1::uuid[]) AND status = 'published' AND receipts_complete_at IS NULL`,
        [complete],
      );
      result.completed = marked.rowCount ?? 0;
    }

    const rows = new Map(page.map((row) => [row.id, row]));
    const missing = pairs.filter((p) => !p.has_receipt && !p.blocked);
    const deadline = Date.now() + this.enqueueTimeoutMs;
    const ensured = await Promise.allSettled(
      missing.map((p) => withDeadline(deadline, () => this.ensureRunnable(p.consumer, rows.get(p.id)!))),
    );
    for (const outcome of ensured) {
      if (outcome.status === "fulfilled") {
        if (outcome.value) result.ensured += 1;
      } else {
        // Concurrent replicas can remove each other's job; the next check recreates it.
        result.errors += 1;
        this.logger.warn({ msg: "outbox repair could not ensure a job", errorType: errorType(outcome.reason) });
      }
    }
    return this.record(result);
  }

  /** Claims due events and moves their next check forward first: a crash only delays a check. */
  private async claimPage(): Promise<PageRow[]> {
    const result = await this.pool.query<PageRow>(
      `WITH page AS (
         SELECT id FROM outbox_event
          WHERE status = 'published' AND receipts_complete_at IS NULL AND next_receipt_check_at <= now()
          ORDER BY next_receipt_check_at, id
          LIMIT $1
          FOR UPDATE SKIP LOCKED)
       UPDATE outbox_event e
          SET next_receipt_check_at = now() + make_interval(secs => $2::double precision / 1000.0)
         FROM page WHERE e.id = page.id
       RETURNING e.id, e.topic, e.schema_version`,
      [this.config.batchSize, this.config.recheckMs],
    );
    return result.rows;
  }

  private async pairs(ids: string[], consumers: string[]): Promise<PairRow[]> {
    if (ids.length === 0) return [];
    const result = await this.pool.query<PairRow>(
      `SELECT d.id, d.consumer,
              EXISTS (SELECT 1 FROM outbox_receipt r WHERE r.event_id = d.id AND r.consumer = d.consumer) AS has_receipt,
              EXISTS (SELECT 1 FROM outbox_consumer_block b WHERE b.event_id = d.id AND b.consumer = d.consumer) AS blocked
         FROM unnest($1::uuid[], $2::text[]) AS d(id, consumer)`,
      [ids, consumers],
    );
    return result.rows;
  }

  /** Returns true when it added a job. */
  private async ensureRunnable(consumer: string, row: PageRow): Promise<boolean> {
    const queue = this.queues.queue(consumer);
    const job = await queue.getJob(row.id);
    if (job) {
      const state = await job.getState();
      if (RUNNABLE.has(state)) return false;
      // Completed (its receipt is missing) or terminally failed after transient errors.
      await job.remove();
    }
    await this.queues.add(consumer, { eventId: row.id, topic: row.topic, schemaVersion: row.schema_version });
    return true;
  }

  private record(result: RepairResult): RepairResult {
    this.signals.repairEnqueued += result.ensured;
    this.signals.repairErrors += result.errors;
    return result;
  }
}
