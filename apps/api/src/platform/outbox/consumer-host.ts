import { Logger } from "@nestjs/common";
import { outboxEventKey, type OutboxRegistry } from "@melp/contracts";
import { UnrecoverableError, Worker } from "bullmq";
import type { Redis } from "ioredis";
import { OutboxJobSchema, type OutboxJob } from "./outbox-queues.js";
import { errorType, safeErrorType } from "./relay.js";

/** True when outbox_consumer_block holds a committed row for (eventId, consumer). */
export type BlockVerifier = (eventId: string, consumer: string) => Promise<boolean>;

/** The worker's verifier: reads outbox_consumer_block as melp_worker (SELECT granted in 0006). */
export const blockVerifier =
  (pool: { query: (text: string, values: unknown[]) => Promise<{ rowCount: number | null }> }): BlockVerifier =>
  async (eventId, consumer) =>
    ((
      await pool.query("SELECT 1 FROM outbox_consumer_block WHERE event_id = $1 AND consumer = $2", [eventId, consumer])
    ).rowCount ?? 0) > 0;

/** Injection token: every consumer this worker process runs. Empty until the first consumer (4b). */
export const OUTBOX_CONSUMERS = Symbol("OUTBOX_CONSUMERS");

/** A consumer of outbox events. Database consumers extend ReceiptConsumer. */
export interface OutboxConsumer {
  /** Registered consumer name; its login's area first, e.g. "ledger.post_earning". */
  readonly name: string;
  process(job: OutboxJob): Promise<void>;
}

/**
 * Thrown by a handler for a failure that retrying cannot fix. Carries a type
 * name only; anything else becomes "Error". The consumer base turns it into a
 * BlockedConsumerError once the block is durably recorded.
 */
export class PermanentConsumerError extends Error {
  readonly errorType: string;
  constructor(errorType: string) {
    const safe = safeErrorType(errorType);
    super(safe);
    this.name = "PermanentConsumerError";
    this.errorType = safe;
  }
}

/**
 * Thrown after the (event, consumer, type) block is committed to
 * outbox_consumer_block, as ReceiptConsumer does. The host still checks that
 * row before it stops retries: repair relies on it to leave the pair alone.
 */
export class BlockedConsumerError extends Error {
  readonly errorType: string;
  constructor(errorType: string) {
    const safe = safeErrorType(errorType);
    super(safe);
    this.name = "BlockedConsumerError";
    this.errorType = safe;
  }
}

/** What BullMQ stores for a failed attempt: the type name, never the original message. */
export class ConsumerAttemptError extends Error {
  constructor(type: string) {
    super(type);
    this.name = "ConsumerAttemptError";
  }
}

export class MissingConsumerError extends Error {
  constructor(problems: string[]) {
    super(`Refusing to start: the outbox registry and this worker's consumers disagree:\n- ${problems.join("\n- ")}`);
    this.name = "MissingConsumerError";
  }
}

/**
 * Runs one BullMQ Worker per consumer. Refuses to start unless every consumer
 * the registry declares has a handler here ("consumers before producers") and
 * every handler is declared. Never completes a job it does not recognise.
 */
export class ConsumerHost {
  private readonly logger = new Logger(ConsumerHost.name);
  private readonly workers: Worker[] = [];

  constructor(
    private readonly consumers: readonly OutboxConsumer[],
    private readonly registry: OutboxRegistry,
    private readonly connect: () => Redis,
    private readonly options: { prefix: string; concurrency: number },
    private readonly isBlocked: BlockVerifier,
  ) {}

  assertComplete(): void {
    const declared = new Set(Object.values(this.registry).flatMap((r) => r.consumers));
    const handled = new Set(this.consumers.map((c) => c.name));
    const problems = [
      ...[...declared].filter((name) => !handled.has(name)).map((name) => `${name} is declared but has no handler`),
      ...[...handled].filter((name) => !declared.has(name)).map((name) => `${name} has a handler but is not declared`),
    ];
    if (handled.size !== this.consumers.length) problems.push("two handlers share a consumer name");
    if (problems.length > 0) throw new MissingConsumerError(problems);
  }

  start(): void {
    this.assertComplete();
    for (const consumer of this.consumers) {
      const worker = new Worker(consumer.name, (job) => this.handle(consumer, job.data), {
        connection: this.connect(),
        prefix: this.options.prefix,
        concurrency: this.options.concurrency,
      });
      worker.on("error", (error) =>
        this.logger.error({ msg: "consumer worker error", consumer: consumer.name, errorType: errorType(error) }),
      );
      this.workers.push(worker);
    }
  }

  /** Exposed for tests: the processor BullMQ runs for each job. */
  async handle(consumer: OutboxConsumer, data: unknown): Promise<void> {
    const parsed = OutboxJobSchema.safeParse(data);
    const registration = parsed.success
      ? this.registry[outboxEventKey({ topic: parsed.data.topic, schemaVersion: parsed.data.schemaVersion })]
      : undefined;
    if (!parsed.success || !registration?.consumers.includes(consumer.name)) {
      throw new UnrecoverableError("UnregisteredJob");
    }
    try {
      await consumer.process(parsed.data);
    } catch (error) {
      // Only a block committed in PostgreSQL ends retries; the host checks the
      // row itself rather than trusting the error. Anything else is retried, so
      // a job never fails terminally without a block for repair to honour.
      if (error instanceof BlockedConsumerError && (await this.verified(parsed.data.eventId, consumer.name))) {
        throw new UnrecoverableError(error.errorType);
      }
      throw new ConsumerAttemptError(error instanceof BlockedConsumerError ? "UnrecordedBlock" : errorType(error));
    }
  }

  private async verified(eventId: string, consumer: string): Promise<boolean> {
    try {
      return await this.isBlocked(eventId, consumer);
    } catch {
      return false;
    }
  }

  /** Waits for active jobs. The caller enforces the hard shutdown deadline. */
  async close(): Promise<void> {
    await Promise.allSettled(this.workers.map((w) => w.close()));
  }
}
