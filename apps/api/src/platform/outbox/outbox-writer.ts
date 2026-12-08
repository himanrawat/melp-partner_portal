import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  MAX_OUTBOX_PAYLOAD_BYTES,
  type OutboxEventDefinition,
  type OutboxRegistry,
  outboxEventKey,
} from "@melp/contracts";
import { schema } from "@melp/db";
import { sql } from "drizzle-orm";
import type { z } from "zod";
import type { Tx } from "../database/database.js";

/** Injection token for the outbox registry. Defaults to @melp/contracts' OUTBOX_REGISTRY. */
export const OUTBOX_REGISTRY_TOKEN = Symbol("OUTBOX_REGISTRY");

/**
 * An event whose (topic, schemaVersion) is not registered, or whose definition
 * is not the registered one: a programming error. Consumers before producers.
 */
export class UnregisteredOutboxEventError extends Error {
  constructor(key: string, reason: string) {
    super(`Outbox event ${key} ${reason}`);
    this.name = "UnregisteredOutboxEventError";
  }
}

/** A payload that does not match its event's contract: a programming error. */
export class OutboxPayloadError extends Error {
  constructor(key: string, reason: string) {
    // Field paths and sizes only: payload values never reach messages or logs.
    super(`Outbox payload for ${key} rejected: ${reason}`);
    this.name = "OutboxPayloadError";
  }
}

/**
 * Writes outbox events (ADR 0006) inside the caller's withTenant()
 * transaction, so an event commits or rolls back with its business change.
 *
 * The organization comes from the transaction's tenant (app_current_org()),
 * never from the caller. Global events (no organization) use writeGlobal(),
 * which arrives with the commercial-rules module and its staff transaction.
 */
@Injectable()
export class OutboxWriter {
  constructor(@Inject(OUTBOX_REGISTRY_TOKEN) private readonly registry: OutboxRegistry) {}

  async write<S extends z.ZodType>(tx: Tx, event: OutboxEventDefinition<S>, payload: z.input<S>): Promise<string> {
    const key = outboxEventKey(event);
    // Fail fast in the producer. The relay still blocks unknown pairs, because
    // an older relay replica may lack the pair during a rolling deploy.
    const registered = this.registry[key];
    if (!registered) throw new UnregisteredOutboxEventError(key, "is not registered");
    if (registered.event !== event) {
      throw new UnregisteredOutboxEventError(key, "does not use the registered definition");
    }
    const parsed = event.payload.safeParse(payload);
    if (!parsed.success) {
      const paths = parsed.error.issues.map((issue) => issue.path.map(String).join(".") || "(root)");
      throw new OutboxPayloadError(key, `invalid at ${[...new Set(paths)].join(", ")}`);
    }
    // An early, readable check. The database enforces the same limit on its
    // own jsonb text, which can be slightly longer (it adds spaces), so a
    // payload just under this limit can still be refused there.
    const bytes = Buffer.byteLength(JSON.stringify(parsed.data), "utf8");
    if (bytes > MAX_OUTBOX_PAYLOAD_BYTES) {
      throw new OutboxPayloadError(key, `${bytes} bytes exceeds ${MAX_OUTBOX_PAYLOAD_BYTES}`);
    }
    // melp_app cannot read outbox rows back, so the id is generated here
    // rather than returned by the database.
    const id = randomUUID();
    // Names only the five columns melp_app may insert. Drizzle's insert()
    // lists every column (writing DEFAULT for the rest), and PostgreSQL
    // requires INSERT privilege on each column named, so it would be refused.
    // Values are bound parameters; the organization comes from the tenant.
    await tx.execute(sql`
      INSERT INTO ${schema.outboxEvent} (id, topic, schema_version, organization_id, payload)
      VALUES (${id}, ${event.topic}, ${event.schemaVersion}, app_current_org(), ${JSON.stringify(parsed.data)}::jsonb)`);
    return id;
  }
}
