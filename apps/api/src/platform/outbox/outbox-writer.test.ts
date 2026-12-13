import { MAX_OUTBOX_PAYLOAD_BYTES, defineOutboxEvent, defineOutboxRegistry } from "@melp/contracts";
import { schema } from "@melp/db";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { Tx } from "../database/database.js";
import { OutboxPayloadError, OutboxWriter, UnregisteredOutboxEventError } from "./outbox-writer.js";

const dealAccepted = defineOutboxEvent({
  topic: "deal.accepted",
  schemaVersion: 1,
  payload: z.object({ dealId: z.uuid(), note: z.string().optional() }),
});

const registry = defineOutboxRegistry([{ event: dealAccepted, consumers: ["test.consumer"] }]);
const writer = () => new OutboxWriter(registry);

/** A transaction stub that records statements; the database behaviour is in the integration test. */
const recordingTx = () => {
  const inserts: unknown[] = [];
  const tx = { execute: async (statement: unknown) => void inserts.push(statement) } as unknown as Tx;
  return { tx, inserts };
};

describe("OutboxWriter (no database)", () => {
  it("keeps the database and contract payload limits in step", () => {
    expect(MAX_OUTBOX_PAYLOAD_BYTES).toBe(schema.MAX_OUTBOX_PAYLOAD_BYTES);
  });

  it("rejects an invalid payload before touching the database, naming paths but not values", async () => {
    const { tx, inserts } = recordingTx();
    const error = await writer()
      .write(tx, dealAccepted, { dealId: "secret-customer@example.com" } as never)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(OutboxPayloadError);
    expect((error as Error).message).toContain("dealId");
    expect((error as Error).message).not.toContain("secret-customer");
    expect(inserts).toEqual([]);
  });

  it("rejects a payload over the size limit before touching the database", async () => {
    const { tx, inserts } = recordingTx();
    await expect(
      writer().write(tx, dealAccepted, {
        dealId: "6f1b9c2e-8a3d-4c5b-9e7f-0a1b2c3d4e5f",
        note: "x".repeat(MAX_OUTBOX_PAYLOAD_BYTES),
      }),
    ).rejects.toThrow(/exceeds 8192/);
    expect(inserts).toEqual([]);
  });

  it("refuses an unregistered event before touching the database", async () => {
    const { tx, inserts } = recordingTx();
    const unregistered = defineOutboxEvent({ topic: "deal.rejected", schemaVersion: 1, payload: z.object({}) });
    await expect(writer().write(tx, unregistered, {})).rejects.toThrow(UnregisteredOutboxEventError);
    await expect(writer().write(tx, unregistered, {})).rejects.toThrow(/deal.rejected@1 is not registered/);
    expect(inserts).toEqual([]);
  });

  it("refuses a look-alike definition registered under the same key", async () => {
    const { tx, inserts } = recordingTx();
    const lookAlike = defineOutboxEvent({
      topic: "deal.accepted",
      schemaVersion: 1,
      payload: z.object({ anything: z.string() }),
    });
    await expect(writer().write(tx, lookAlike, { anything: "x" })).rejects.toThrow(
      /does not use the registered definition/,
    );
    expect(inserts).toEqual([]);
  });

  it("issues one insert and returns a generated id", async () => {
    const { tx, inserts } = recordingTx();
    const id = await writer().write(tx, dealAccepted, { dealId: "6f1b9c2e-8a3d-4c5b-9e7f-0a1b2c3d4e5f" });
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(inserts).toHaveLength(1);
  });
});
