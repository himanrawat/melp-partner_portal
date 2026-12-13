import "reflect-metadata";
import { defineOutboxEvent, defineOutboxRegistry } from "@melp/contracts";
import { createTestDatabase, type TestDatabase } from "@melp/db/testing";
import { schema } from "@melp/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { Database, createPool } from "../database/database.js";
import type { TenantContext } from "../database/tenant-context.js";
import { OutboxWriter } from "./outbox-writer.js";

const dealAccepted = defineOutboxEvent({
  topic: "deal.accepted",
  schemaVersion: 1,
  payload: z.object({ dealId: z.uuid() }),
});
const settings = { poolMax: 2, statementTimeoutMs: 15_000, connectTimeoutMs: 2_000 };
const userId = "00000000-0000-4000-8000-0000000000aa";

let db: TestDatabase;
let database: Database;
let orgA: string;
const writer = new OutboxWriter(defineOutboxRegistry([{ event: dealAccepted, consumers: ["test.consumer"] }]));
const asTenant = (organizationId: string): TenantContext => ({ organizationId, userId, actorKind: "partner_member" });
const dealId = () => crypto.randomUUID();

beforeAll(async () => {
  db = await createTestDatabase();
  orgA = (
    await db.owner.query<{ id: string }>("INSERT INTO organization (name) VALUES ('Fictional Partner A') RETURNING id")
  ).rows[0]!.id;
  database = new Database(createPool({ url: db.urls.app, ...settings }));
  await database.onModuleInit();
});

afterAll(async () => {
  await database?.onApplicationShutdown();
  await db?.drop();
});

describe("OutboxWriter with real PostgreSQL", () => {
  it("commits the event with the business change, stamped with the tenant's organization", async () => {
    const payload = { dealId: dealId() };
    const id = await database.withTenant(asTenant(orgA), async (tx) => {
      await tx.insert(schema.dealRegistration).values({
        organizationId: orgA,
        customerName: "Customer of A",
        customerCountry: "ZZ",
        contactName: "Test Contact",
        contactEmail: "contact@example.test",
        title: "Test deal",
        description: "Test fixture",
        createdBy: userId,
      });
      return writer.write(tx, dealAccepted, payload);
    });
    const row = await db.owner.query(
      "SELECT topic, schema_version, organization_id, payload, status FROM outbox_event WHERE id = $1",
      [id],
    );
    expect(row.rows[0]).toEqual({
      topic: "deal.accepted",
      schema_version: 1,
      organization_id: orgA,
      payload,
      status: "pending",
    });
  });

  it("loses the event when the business transaction fails", async () => {
    let id = "";
    await expect(
      database.withTenant(asTenant(orgA), async (tx) => {
        id = await writer.write(tx, dealAccepted, { dealId: dealId() });
        throw new Error("business change failed");
      }),
    ).rejects.toThrow("business change failed");
    expect((await db.owner.query("SELECT 1 FROM outbox_event WHERE id = $1", [id])).rowCount).toBe(0);
  });

  it("cannot be used outside a tenant transaction to write a global event", async () => {
    const pool = createPool({ url: db.urls.app, ...settings });
    try {
      const orm = (await import("drizzle-orm/node-postgres")).drizzle(pool, { schema });
      // 42501 is shared by "permission denied" and RLS refusals: check the RLS message too.
      await expect(orm.transaction((tx) => writer.write(tx, dealAccepted, { dealId: dealId() }))).rejects.toMatchObject(
        {
          cause: { code: "42501", message: expect.stringMatching(/row-level security/) },
        },
      );
    } finally {
      await pool.end();
    }
  });
});
