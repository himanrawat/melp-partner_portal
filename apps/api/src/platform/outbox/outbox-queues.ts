import { Queue } from "bullmq";
import type { Redis } from "ioredis";
import { z } from "zod";

/**
 * One BullMQ queue per consumer, named after the consumer, so each consumer
 * has its own retries, failed set and receipt (ADR 0006). A job is
 * `{ eventId, topic, schemaVersion }` with jobId = eventId: never the payload.
 */
export const OutboxJobSchema = z.strictObject({
  eventId: z.uuid(),
  topic: z.string(),
  schemaVersion: z.number().int().min(1),
});
export type OutboxJob = z.infer<typeof OutboxJobSchema>;

/** Failures carry only a type name: messages can contain personal data. */
export class EnqueueTimeoutError extends Error {
  constructor() {
    super("EnqueueTimeoutError");
    this.name = "EnqueueTimeoutError";
  }
}
export class EnqueueFailedError extends Error {
  constructor() {
    super("EnqueueFailedError");
    this.name = "EnqueueFailedError";
  }
}

export interface ConsumerJobOptions {
  readonly attempts: number;
  readonly backoffMs: number;
}

/** Completed jobs are kept a day (evidence for operators); failed jobs until repair handles them. */
const KEEP_COMPLETED = { age: 86_400, count: 10_000 };

export class OutboxQueues {
  private readonly queues = new Map<string, Queue>();

  constructor(
    private readonly producer: Redis,
    private readonly prefix: string,
    private readonly jobOptions: ConsumerJobOptions,
  ) {}

  /** False while Redis is known to be unreachable; a hung Redis still reads as ready. */
  get producerReady(): boolean {
    return this.producer.status === "ready";
  }

  queue(consumer: string): Queue {
    let queue = this.queues.get(consumer);
    if (!queue) {
      queue = new Queue(consumer, { connection: this.producer, prefix: this.prefix, skipWaitingForReady: true });
      // Connection errors surface through the calls themselves; do not crash on the event.
      queue.on("error", () => undefined);
      this.queues.set(consumer, queue);
    }
    return queue;
  }

  async add(consumer: string, job: OutboxJob): Promise<void> {
    await this.queue(consumer).add("event", job, {
      jobId: job.eventId,
      attempts: this.jobOptions.attempts,
      backoff: { type: "exponential", delay: this.jobOptions.backoffMs },
      removeOnComplete: KEEP_COMPLETED,
      removeOnFail: false,
      stackTraceLimit: 1,
    });
  }

  async close(): Promise<void> {
    await Promise.allSettled([...this.queues.values()].map((q) => q.close()));
  }
}

/**
 * Runs fn with a deadline. On timeout it rejects with EnqueueTimeoutError; any
 * other failure becomes EnqueueFailedError. fn may still finish later: a late
 * add is harmless because receipts make a duplicate job safe.
 */
export async function withDeadline<T>(deadline: number, fn: () => Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const remaining = Math.max(0, deadline - Date.now());
  try {
    return await Promise.race([
      fn().catch((error: unknown) => {
        // ioredis's commandTimeout rejects with a plain Error of this message.
        const timedOut =
          error instanceof EnqueueTimeoutError || (error instanceof Error && error.message === "Command timed out");
        throw timedOut ? new EnqueueTimeoutError() : new EnqueueFailedError();
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new EnqueueTimeoutError()), remaining);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
