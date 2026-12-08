import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, inTransaction, type TestDatabase } from "../src/testing/index.js";

/**
 * Identity tables (ADR 0008): melp_auth reaches only its four tables;
 * melp_app sees only the signed-in user's own identity rows and never a
 * password or another user's data.
 */
let db: TestDatabase;
let orgA: string;
let orgB: string;
let alice: string;
let bob: string;

const AUTH_TABLES = ["auth_user", "auth_session", "identity_link", "auth_verification"];

beforeAll(async () => {
  db = await createTestDatabase();
  const orgs = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name) VALUES ('Fictional Partner A'), ('Fictional Partner B') RETURNING id",
  );
  [orgA, orgB] = orgs.rows.map((r) => r.id) as [string, string];
  const users = await db.auth.query<{ id: string }>(
    `INSERT INTO auth_user (name, email) VALUES ('Alice', 'alice@a.example'), ('Bob', 'bob@b.example') RETURNING id`,
  );
  [alice, bob] = users.rows.map((r) => r.id) as [string, string];
  await db.auth.query(
    `INSERT INTO identity_link (account_id, provider_id, user_id, password)
     VALUES ($1::text, 'credential', $1::uuid, 'hash-a'), ($2::text, 'credential', $2::uuid, 'hash-b')`,
    [alice, bob],
  );
  await db.auth.query(
    `INSERT INTO auth_session (token, user_id, expires_at)
     VALUES ('token-a', $1, now() + interval '1 day'), ('token-b', $2, now() + interval '1 day')`,
    [alice, bob],
  );
  await db.owner.query(
    `INSERT INTO organization_membership (organization_id, user_id, role)
     VALUES ($1, $3, 'partner_admin'), ($2, $4, 'partner_sales')`,
    [orgA, orgB, alice, bob],
  );
  await db.owner.query("INSERT INTO deal_registration (organization_id, customer_name) VALUES ($1, 'Customer of A')", [
    orgA,
  ]);
});

afterAll(async () => {
  await db?.drop();
});

describe("melp_auth (Better Auth's login)", () => {
  it("is not a superuser, cannot bypass RLS and owns no tables", async () => {
    const role = await db.auth.query("SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user");
    expect(role.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });
    const owned = await db.auth.query("SELECT count(*)::int AS n FROM pg_tables WHERE tableowner = current_user");
    expect(owned.rows[0].n).toBe(0);
  });

  it("has privileges on the four identity tables and no other table", async () => {
    const tables = await db.auth.query<{ name: string }>(
      `SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
          AND (has_table_privilege(c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
               OR has_any_column_privilege(c.oid, 'SELECT, INSERT, UPDATE, REFERENCES'))
        ORDER BY 1`,
    );
    expect(tables.rows.map((r) => r.name)).toEqual([...AUTH_TABLES].sort());
  });

  it("reads every user's identity rows (it resolves sessions before anyone is known)", async () => {
    const sessions = await db.auth.query("SELECT token FROM auth_session ORDER BY token");
    expect(sessions.rows).toEqual([{ token: "token-a" }, { token: "token-b" }]);
  });

  it("cannot read partner data or memberships", async () => {
    await expect(db.auth.query("SELECT * FROM deal_registration")).rejects.toThrow(/permission denied/);
    await expect(db.auth.query("SELECT * FROM organization_membership")).rejects.toThrow(/permission denied/);
    await expect(db.auth.query("SELECT * FROM organization")).rejects.toThrow(/permission denied/);
  });
});

describe("melp_app on identity tables", () => {
  it("sees only the signed-in user's own profile, sessions and memberships", async () => {
    const seen = await inTransaction(db.app, { userId: alice }, async (c) => ({
      users: (await c.query("SELECT email FROM auth_user")).rows,
      sessions: (await c.query("SELECT user_id FROM auth_session")).rows,
      memberships: (await c.query("SELECT organization_id FROM organization_membership")).rows,
    }));
    expect(seen).toEqual({
      users: [{ email: "alice@a.example" }],
      sessions: [{ user_id: alice }],
      memberships: [{ organization_id: orgA }],
    });
  });

  it("sees no identity rows when no user is set", async () => {
    const counts = await inTransaction(db.app, {}, async (c) => ({
      users: (await c.query("SELECT id FROM auth_user")).rowCount,
      sessions: (await c.query("SELECT id FROM auth_session")).rowCount,
      memberships: (await c.query("SELECT id FROM organization_membership")).rowCount,
    }));
    expect(counts).toEqual({ users: 0, sessions: 0, memberships: 0 });
  });

  it("hides another user's rows even with a guessed id", async () => {
    const rows = await inTransaction(db.app, { userId: alice }, (c) =>
      c.query("SELECT id FROM auth_user WHERE id = $1", [bob]),
    );
    expect(rows.rowCount).toBe(0);
  });

  it("cannot read passwords, session tokens or verification values", async () => {
    await expect(inTransaction(db.app, { userId: alice }, (c) => c.query("SELECT password FROM identity_link"))).rejects.toThrow(
      /permission denied/,
    );
    await expect(inTransaction(db.app, { userId: alice }, (c) => c.query("SELECT token FROM auth_session"))).rejects.toThrow(
      /permission denied/,
    );
    await expect(inTransaction(db.app, { userId: alice }, (c) => c.query("SELECT * FROM auth_verification"))).rejects.toThrow(
      /permission denied/,
    );
  });

  it("cannot create users, sessions or memberships", async () => {
    await expect(
      inTransaction(db.app, { userId: alice }, (c) =>
        c.query("INSERT INTO auth_user (name, email) VALUES ('Eve', 'eve@e.example')"),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      inTransaction(db.app, { userId: alice }, (c) =>
        c.query("INSERT INTO organization_membership (organization_id, user_id, role) VALUES ($1, $2, 'partner_admin')", [
          orgB,
          alice,
        ]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("changes the active organization of its own session only", async () => {
    const own = await inTransaction(db.app, { userId: alice }, (c) =>
      c.query("UPDATE auth_session SET active_organization_id = $1 WHERE user_id = $2", [orgA, alice]),
    );
    expect(own.rowCount).toBe(1);
    const other = await inTransaction(db.app, { userId: alice }, (c) =>
      c.query("UPDATE auth_session SET active_organization_id = $1 WHERE user_id = $2", [orgA, bob]),
    );
    expect(other.rowCount).toBe(0);
    await expect(
      inTransaction(db.app, { userId: alice }, (c) =>
        c.query("UPDATE auth_session SET expires_at = now() + interval '10 years' WHERE user_id = $1", [alice]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("lists the names of organizations the user belongs to, but no tenant-owned rows without an active organization", async () => {
    const seen = await inTransaction(db.app, { userId: alice }, async (c) => ({
      orgs: (await c.query("SELECT name FROM organization")).rows,
      deals: (await c.query("SELECT id FROM deal_registration")).rowCount,
      postings: (await c.query("SELECT id FROM posting")).rowCount,
    }));
    expect(seen).toEqual({ orgs: [{ name: "Fictional Partner A" }], deals: 0, postings: 0 });
  });

  it("stops listing an organization once the membership is removed", async () => {
    await db.owner.query("UPDATE organization_membership SET status = 'removed' WHERE user_id = $1", [alice]);
    try {
      const orgs = await inTransaction(db.app, { userId: alice }, (c) => c.query("SELECT name FROM organization"));
      expect(orgs.rowCount).toBe(0);
    } finally {
      await db.owner.query("UPDATE organization_membership SET status = 'active' WHERE user_id = $1", [alice]);
    }
  });
});

describe("identity constraints", () => {
  it("rejects an unknown approval status and membership role", async () => {
    await expect(db.auth.query("UPDATE auth_user SET approval_status = 'maybe' WHERE id = $1", [alice])).rejects.toThrow(
      /auth_user_approval_status_values/,
    );
    await expect(
      db.owner.query("INSERT INTO organization_membership (organization_id, user_id, role) VALUES ($1, $2, 'owner')", [
        orgB,
        alice,
      ]),
    ).rejects.toThrow(/organization_membership_role_values/);
  });

  it("starts every new user as pending approval", async () => {
    const row = await db.auth.query("SELECT approval_status FROM auth_user WHERE id = $1", [alice]);
    expect(row.rows[0].approval_status).toBe("pending");
  });
});
