import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, inTransaction, insertTestDeal, type TestDatabase } from "../src/testing/index.js";

let db: TestDatabase;
let orgA: string;
let orgB: string;
let dealB: string;
/** Deals are read only in an active member's transaction (migration 0026). */
const MEMBER = "partner_member";

beforeAll(async () => {
  db = await createTestDatabase();
  const orgs = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name) VALUES ('Fictional Partner A'), ('Fictional Partner B') RETURNING id",
  );
  [orgA, orgB] = orgs.rows.map((r) => r.id) as [string, string];
  await insertTestDeal(db.owner, orgA, "Customer of A");
  dealB = await insertTestDeal(db.owner, orgB, "Customer of B");
});

afterAll(async () => {
  await db?.drop();
});

describe("the application role", () => {
  it("is not a superuser, cannot bypass RLS, and owns no tables", async () => {
    const role = await db.app.query("SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user");
    expect(role.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });
    const owned = await db.app.query(
      "SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public' AND tableowner = current_user",
    );
    expect(owned.rows[0].n).toBe(0);
  });
});

describe("row-level security", () => {
  it("shows a partner only its own rows", async () => {
    const rows = await inTransaction(db.app, { orgId: orgA, actorKind: MEMBER }, (c) =>
      c.query("SELECT customer_name FROM deal_registration"),
    );
    expect(rows.rows).toEqual([{ customer_name: "Customer of A" }]);
  });

  it("shows nothing when no organization is set", async () => {
    const rows = await inTransaction(db.app, {}, (c) => c.query("SELECT * FROM deal_registration"));
    expect(rows.rowCount).toBe(0);
  });

  it("hides another partner's row even with a guessed ID", async () => {
    const rows = await inTransaction(db.app, { orgId: orgA, actorKind: MEMBER }, (c) =>
      c.query("SELECT * FROM deal_registration WHERE id = $1", [dealB]),
    );
    expect(rows.rowCount).toBe(0);
  });

  it("cannot update another partner's row", async () => {
    const result = await inTransaction(db.app, { orgId: orgA, actorKind: MEMBER }, (c) =>
      c.query("UPDATE deal_registration SET status = 'won' WHERE id = $1", [dealB]),
    );
    expect(result.rowCount).toBe(0);
    const check = await db.owner.query("SELECT status FROM deal_registration WHERE id = $1", [dealB]);
    expect(check.rows[0].status).toBe("submitted");
  });

  it("cannot insert a row for another partner", async () => {
    await expect(
      inTransaction(db.app, { orgId: orgA, actorKind: MEMBER }, (c) =>
        c.query(
          `INSERT INTO deal_registration
             (organization_id, customer_name, customer_country, contact_name, contact_email, title, description, created_by)
           VALUES ($1, 'x', 'ZZ', 'x', 'x@example.test', 'x', 'x', gen_random_uuid())`,
          [orgB],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("transaction-local context", () => {
  it("does not leak to the next transaction on the same pooled connection", async () => {
    const client = await db.app.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('app.org_id', $1, true)", [orgA]);
      await client.query("COMMIT");
      const after = await client.query("SELECT * FROM deal_registration");
      expect(after.rowCount).toBe(0);
    } finally {
      client.release();
    }
  });
});

describe("organizations", () => {
  it("are visible only to themselves", async () => {
    const asA = await inTransaction(db.app, { orgId: orgA }, (c) =>
      c.query<{ id: string }>("SELECT id FROM organization"),
    );
    expect(asA.rows.map((r) => r.id)).toEqual([orgA]);
    const none = await inTransaction(db.app, {}, (c) => c.query("SELECT id FROM organization"));
    expect(none.rowCount).toBe(0);
  });
});
