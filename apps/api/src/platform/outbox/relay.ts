import { Logger } from "@nestjs/common";
import { outboxEventKey, type OutboxRegistry } from "@melp/contracts";
import type pg from "pg";
import type { WorkerConfig } from "../worker/worker-config.js";
import { type OutboxQueues, withDeadline } from "./outbox-queues.js";
import type { WorkerSignals } from "./signals.js";

/** Error type stored for an event whose (topic, schemaVersion) is not registered. */
export const UNREGISTERED_TOPIC = "UnregisteredTopic";

const ERROR_TYPE = /^[A-Za-z][A-Za-z0-9_]{0,99}$/;
/** A value safe to store as an error type (the database's format), else "Error". */
export const safeErrorType = (value: string): string => (ERROR_TYPE.test(value) ? value : "Error");
/** An error's class name, safe to store: never its message. */
export const errorType = (error: unknown): string => (error instanceof Error ? safeErrorType(error.name) : "Error");

interface Claimed {
  id: string;
  topic: string;
  schema_version: number;
  claim_token: string;
}

interface Outcome {
  id: string;
  token: string;
  ok: boolean;
  permanent: boolean;
  errorType: string | null;
}

export interface RelayResult {
  claimed: number;
  published: number;
  failed: number;
  stale: number;
  skipped: boolean;
}

/**
 * The outbox relay (ADR 0006): claim due events in a short statement, enqueue
 * them with no transaction open, then write every outcome in one fenced
 * statement. A crash at any point only lets the lease expire; the event is
 * claimed again. Runs as melp_worker.
 */
export class OutboxRelay {
  private readonly logger = new Logger(OutboxRelay.name);

  constructor(
    private readonly pool: pg.Pool,
    private readonly queues: OutboxQueues,
    private readonly registry: OutboxRegistry,
    private readonly config: WorkerConfig["relay"],
    private readonly repairAfterMs: number,
    private readonly signals: WorkerSignals,
  ) {}

  async runOnce(): Promise<RelayResult> {
    // A Redis known to be down: claim nothing, so attempts are not spent.
    if (!this.queues.producerReady) return { claimed: 0, published: 0, failed: 0, stale: 0, skipped: true };

    const claimed = await this.claim();
    if (claimed.length === 0) return { claimed: 0, published: 0, failed: 0, stale: 0, skipped: false };

    // One deadline for every add of the batch, inside the lease (see worker-config.ts).
    const deadline = Date.now() + this.config.enqueueTimeoutMs;
    const outcomes = await Promise.all(claimed.map((row) => this.enqueue(row, deadline)));

    const written = await this.writeOutcomes(outcomes);
    const stale = outcomes.length - written.size;
    const failed = outcomes.filter((o) => !o.ok).length;
    this.signals.enqueueFailures += outcomes.filter((o) => !o.ok && !o.permanent).length;
    this.signals.staleOutcomes += stale;
    if (stale > 0) this.logger.warn({ msg: "discarded stale outbox outcomes", count: stale });
    return { claimed: claimed.length, published: outcomes.length - failed, failed, stale, skipped: false };
  }

  private async claim(): Promise<Claimed[]> {
    const result = await this.pool.query<Claimed>(
      `WITH due AS (
         SELECT id FROM outbox_event
          WHERE status = 'pending' AND next_attempt_at <= now()
            AND (claimed_until IS NULL OR claimed_until <= now())
          ORDER BY next_attempt_at, id
          LIMIT $1
          FOR UPDATE SKIP LOCKED)
       UPDATE outbox_event e
          SET claimed_until = now() + make_interval(secs => $2::double precision / 1000.0),
              claim_token = gen_random_uuid()
         FROM due WHERE e.id = due.id
       RETURNING e.id, e.topic, e.schema_version, e.claim_token`,
      [this.config.batchSize, this.config.leaseMs],
    );
    return result.rows;
  }

  private async enqueue(row: Claimed, deadline: number): Promise<Outcome> {
    const base = { id: row.id, token: row.claim_token };
    const registration = this.registry[outboxEventKey({ topic: row.topic, schemaVersion: row.schema_version })];
    if (!registration) return { ...base, ok: false, permanent: true, errorType: UNREGISTERED_TOPIC };

    const job = { eventId: row.id, topic: row.topic, schemaVersion: row.schema_version };
    const results = await Promise.allSettled(
      registration.consumers.map((consumer) => withDeadline(deadline, () => this.queues.add(consumer, job))),
    );
    const failure = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failure) return { ...base, ok: false, permanent: false, errorType: errorType(failure.reason) };
    return { ...base, ok: true, permanent: false, errorType: null };
  }

  /** One fenced statement for the whole batch; returns the ids it updated. */
  private async writeOutcomes(outcomes: Outcome[]): Promise<Set<string>> {
    const result = await this.pool.query<{ id: string }>(
      `UPDATE outbox_event e SET
         status = CASE WHEN o.ok THEN 'published'
                       WHEN o.permanent OR e.attempts + 1 >= $6 THEN 'blocked'
                       ELSE 'pending' END,
         published_at = CASE WHEN o.ok THEN now() END,
         next_receipt_check_at = CASE WHEN o.ok THEN now() + make_interval(secs => $7::double precision / 1000.0) END,
         attempts = CASE WHEN o.ok THEN e.attempts ELSE e.attempts + 1 END,
         last_error_type = CASE WHEN o.ok THEN e.last_error_type ELSE o.error_type END,
         next_attempt_at = CASE WHEN o.ok THEN e.next_attempt_at
           ELSE now() + make_interval(secs =>
             least($8::double precision * 2 ^ e.attempts, $9::double precision) * (0.5 + random() / 2) / 1000.0) END,
         claimed_until = NULL,
         claim_token = NULL
       FROM unnest($1::uuid[], $2::uuid[], $3::bool[], $4::bool[], $5::text[]) AS o(id, token, ok, permanent, error_type)
       WHERE e.id = o.id AND e.status = 'pending' AND e.claim_token = o.token
       RETURNING e.id`,
      [
        outcomes.map((o) => o.id),
        outcomes.map((o) => o.token),
        outcomes.map((o) => o.ok),
        outcomes.map((o) => o.permanent),
        outcomes.map((o) => o.errorType),
        this.config.maxAttempts,
        this.repairAfterMs,
        this.config.backoffBaseMs,
        this.config.backoffMaxMs,
      ],
    );
    return new Set(result.rows.map((r) => r.id));
  }
}
