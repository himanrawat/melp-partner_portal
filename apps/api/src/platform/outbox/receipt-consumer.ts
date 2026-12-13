import { Logger } from "@nestjs/common";
import { outboxEventKey, type OutboxRegistry } from "@melp/contracts";
import { schema } from "@melp/db";
import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type pg from "pg";
import { BlockedConsumerError, PermanentConsumerError, type OutboxConsumer } from "./consumer-host.js";
import type { OutboxJob } from "./outbox-queues.js";

type ConsumerOrm = NodePgDatabase<typeof schema>;
export type ConsumerTx = Parameters<Parameters<ConsumerOrm["transaction"]>[0]>[0];

/** The event a consumer handles, with its payload validated against the registry's schema. */
export interface ConsumedEvent<P = unknown> {
  readonly id: string;
  readonly topic: string;
  readonly schemaVersion: number;
  readonly organizationId: string | null;
  readonly payload: P;
}

export type ReceiptOutcome = "handled" | "duplicate";

/**
 * Base for a consumer whose effect is in PostgreSQL (ADR 0006). One
 * transaction, under the consumer's own login:
 *   1. insert the receipt (event, consumer), on conflict do nothing;
 *   2. if nothing was inserted, another run already handled it: commit, no effect;
 *   3. otherwise read and validate the event and apply the effect;
 *   4. commit receipt and effect together.
 * So the effect happens once however often the job runs. A second run in
 * parallel waits on the receipt's primary key and then finds it.
 *
 * A PermanentConsumerError rolls the effect back, then records the pair in
 * outbox_consumer_block and throws BlockedConsumerError, which ends retries;
 * repair then leaves the pair alone. If the block cannot be written, the
 * error stays retryable. Any other error rolls back and BullMQ retries.
 */
export abstract class ReceiptConsumer<P = unknown> implements OutboxConsumer {
  abstract readonly name: string;
  protected readonly logger = new Logger(this.constructor.name);
  private readonly orm: ConsumerOrm;

  constructor(
    pool: pg.Pool,
    private readonly registry: OutboxRegistry,
  ) {
    this.orm = drizzle(pool, { schema });
  }

  /** The consumer's one database effect. Send every query through `tx`. */
  protected abstract apply(tx: ConsumerTx, event: ConsumedEvent<P>): Promise<void>;

  async process(job: OutboxJob): Promise<void> {
    await this.run(job.eventId);
  }

  async run(eventId: string): Promise<ReceiptOutcome> {
    try {
      return await this.orm.transaction(async (tx) => {
        const inserted = await tx.execute(sql`
          INSERT INTO outbox_receipt (event_id, consumer) VALUES (${eventId}, ${this.name})
          ON CONFLICT (event_id, consumer) DO NOTHING RETURNING event_id`);
        if (inserted.rows.length === 0) return "duplicate";

        const event = await this.load(tx, eventId);
        if (event.organizationId) {
          await tx.execute(sql`SELECT set_config('app.org_id', ${event.organizationId}, true)`);
        }
        await this.apply(tx, event);
        return "handled";
      });
    } catch (error) {
      if (!(error instanceof PermanentConsumerError)) throw error;
      await this.block(eventId, error.errorType);
      throw new BlockedConsumerError(error.errorType);
    }
  }

  private async load(tx: ConsumerTx, eventId: string): Promise<ConsumedEvent<P>> {
    const result = await tx.execute<{
      topic: string;
      schema_version: number;
      organization_id: string | null;
      payload: unknown;
    }>(sql`SELECT topic, schema_version, organization_id, payload FROM outbox_event WHERE id = ${eventId}`);
    const row = result.rows[0];
    if (!row) throw new PermanentConsumerError("UnknownEvent");
    const registration = this.registry[outboxEventKey({ topic: row.topic, schemaVersion: row.schema_version })];
    if (!registration?.consumers.includes(this.name)) throw new PermanentConsumerError("UnregisteredTopic");
    const parsed = registration.event.payload.safeParse(row.payload);
    if (!parsed.success) throw new PermanentConsumerError("InvalidPayload");
    return {
      id: eventId,
      topic: row.topic,
      schemaVersion: row.schema_version,
      organizationId: row.organization_id,
      payload: parsed.data as P,
    };
  }

  /** Durable record of a permanent failure. A failure here propagates, so the job is retried. */
  private async block(eventId: string, type: string): Promise<void> {
    await this.orm.execute(sql`
      INSERT INTO outbox_consumer_block (event_id, consumer, error_type) VALUES (${eventId}, ${this.name}, ${type})
      ON CONFLICT (event_id, consumer) DO NOTHING`);
  }
}
