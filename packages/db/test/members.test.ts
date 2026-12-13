import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, inTransaction, type TestDatabase } from "../src/testing/index.js";

/**
 * Members, join requests and subdomains (ADR 0012): a same-domain sign-up
 * asks to join an organization that allows members; its active admin sees,
 * accepts and declines join requests and adds basic users, but never makes
 * or changes an admin; every organization gets a unique subdomain label.
 */
let db: TestDatabase;
let openOrg: string; // allows members
let closedOrg: string; // does not
let ada: string; // active admin of openOrg
let sid: string; // active sales member of openOrg
let joe: string; // asks to join openOrg
let cal: string; // active admin of closedOrg

beforeAll(async () => {
  db = await createTestDatabase();
  const orgs = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name, allow_members) VALUES ('Open Co', true), ('Closed Co', false) RETURNING id",
  );
  [openOrg, closedOrg] = orgs.rows.map((r) => r.id) as [string, string];
  const users = await db.auth.query<{ id: string }>(
    `INSERT INTO auth_user (name, email) VALUES ('Ada', 'ada@open.example'), ('Sid', 'sid@open.example'),
       ('Joe', 'joe@open.example'), ('Cal', 'cal@closed.example') RETURNING id`,
  );
  [ada, sid, joe, cal] = users.rows.map((r) => r.id) as [string, string, string, string];
  await db.owner.query(
    `INSERT INTO organization_membership (organization_id, user_id, role, status)
     VALUES ($1, $3, 'partner_admin', 'active'), ($1, $4, 'partner_sales', 'active'), ($2, $5, 'partner_admin', 'active')`,
    [openOrg, closedOrg, ada, sid, cal],
  );
});

afterAll(async () => {
  await db?.drop();
});

const signup = (userId: string) => ({ userId, actorKind: "partner_signup" });
const member = (userId: string, orgId: string) => ({ userId, orgId, actorKind: "partner_member" });

describe("join requests (ADR 0012)", () => {
  it("lets a sign-up ask to join an organization that allows members, never as its admin", async () => {
    await inTransaction(db.app, signup(joe), (c) =>
      c.query(
        "INSERT INTO organization_membership (organization_id, user_id, role, status) VALUES ($1, $2, 'partner_sales', 'pending')",
        [openOrg, joe],
      ),
    );
    await expect(
      inTransaction(db.app, signup(joe), (c) =>
        c.query(
          "INSERT INTO organization_membership (organization_id, user_id, role, status) VALUES ($1, $2, 'partner_sales', 'pending')",
          [closedOrg, joe],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      inTransaction(db.app, signup(joe), (c) =>
        c.query(
          "INSERT INTO organization_membership (organization_id, user_id, role, status) VALUES ($1, $2, 'partner_sales', 'active')",
          [openOrg, joe],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("shows a sign-up only organizations that allow members", async () => {
    const seen = await inTransaction(db.app, signup(joe), (c) => c.query("SELECT id FROM organization"));
    expect(seen.rows).toEqual([{ id: openOrg }]);
  });

  it("shows the admin the request and the person, and nobody else in the organization", async () => {
    const asAdmin = await inTransaction(db.app, member(ada, openOrg), async (c) => ({
      requests: (await c.query("SELECT user_id FROM organization_membership WHERE status = 'pending'")).rows,
      people: (await c.query("SELECT name FROM auth_user WHERE id = $1", [joe])).rows,
    }));
    expect(asAdmin).toEqual({ requests: [{ user_id: joe }], people: [{ name: "Joe" }] });
    const asSales = await inTransaction(db.app, member(sid, openOrg), async (c) => ({
      requests: (await c.query("SELECT user_id FROM organization_membership WHERE status = 'pending'")).rowCount,
      people: (await c.query("SELECT name FROM auth_user WHERE id = $1", [joe])).rowCount,
    }));
    expect(asSales).toEqual({ requests: 0, people: 0 });
    const otherAdmin = await inTransaction(db.app, member(cal, openOrg), (c) =>
      c.query("SELECT user_id FROM organization_membership WHERE status = 'pending'"),
    );
    expect(otherAdmin.rowCount).toBe(0);
  });

  it("lets the admin accept with a basic role, but never make an admin", async () => {
    await expect(
      inTransaction(db.app, member(ada, openOrg), (c) =>
        c.query("UPDATE organization_membership SET status = 'active', role = 'partner_admin' WHERE user_id = $1", [
          joe,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
    const bySales = await inTransaction(db.app, member(sid, openOrg), (c) =>
      c.query("UPDATE organization_membership SET status = 'active' WHERE user_id = $1", [joe]),
    );
    expect(bySales.rowCount).toBe(0);
    const accepted = await inTransaction(db.app, member(ada, openOrg), (c) =>
      c.query("UPDATE organization_membership SET status = 'active', role = 'partner_finance' WHERE user_id = $1", [
        joe,
      ]),
    );
    expect(accepted.rowCount).toBe(1);
  });

  it("never lets the admin change another admin's membership", async () => {
    const changed = await inTransaction(db.app, member(ada, openOrg), (c) =>
      c.query("UPDATE organization_membership SET status = 'removed' WHERE user_id = $1", [ada]),
    );
    expect(changed.rowCount).toBe(0);
  });
});

describe("basic users (ADR 0012)", () => {
  it("lets the admin add an active basic user only where Melp allows members", async () => {
    const [newcomer, outsider] = (
      await db.auth.query<{ id: string }>(
        "INSERT INTO auth_user (name, email) VALUES ('Nia', 'nia@open.example'), ('Ola', 'ola@closed.example') RETURNING id",
      )
    ).rows.map((r) => r.id) as [string, string];
    await inTransaction(db.app, member(ada, openOrg), (c) =>
      c.query(
        "INSERT INTO organization_membership (organization_id, user_id, role, status) VALUES ($1, $2, 'partner_marketing', 'active')",
        [openOrg, newcomer],
      ),
    );
    await expect(
      inTransaction(db.app, member(ada, openOrg), (c) =>
        c.query(
          "INSERT INTO organization_membership (organization_id, user_id, role, status) VALUES ($1, $2, 'partner_admin', 'active')",
          [openOrg, outsider],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      inTransaction(db.app, member(cal, closedOrg), (c) =>
        c.query(
          "INSERT INTO organization_membership (organization_id, user_id, role, status) VALUES ($1, $2, 'partner_sales', 'active')",
          [closedOrg, outsider],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      inTransaction(db.app, member(sid, openOrg), (c) =>
        c.query(
          "INSERT INTO organization_membership (organization_id, user_id, role, status) VALUES ($1, $2, 'partner_sales', 'active')",
          [openOrg, outsider],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("roles a partner admin may never give or take (ADR 0012)", () => {
  it("never lets the admin grant or remove a Melp role or a partner admin", async () => {
    const [kim] = (
      await db.auth.query<{ id: string }>(
        "INSERT INTO auth_user (name, email) VALUES ('Kim', 'kim@open.example') RETURNING id",
      )
    ).rows.map((r) => r.id) as [string];
    const asAda = (sql: string, params: unknown[]) =>
      inTransaction(db.app, member(ada, openOrg), (c) => c.query(sql, params));
    const refused = /row-level security|check constraint/;

    // Grant: an admin or a Melp role, on an existing member or a new one.
    for (const role of ["partner_admin", "melp_program_admin"]) {
      await expect(
        asAda("UPDATE organization_membership SET role = $2 WHERE user_id = $1", [sid, role]),
      ).rejects.toThrow(refused);
      await expect(
        asAda(
          "INSERT INTO organization_membership (organization_id, user_id, role, status) VALUES ($1, $2, $3, 'active')",
          [openOrg, kim, role],
        ),
      ).rejects.toThrow(refused);
    }
    // Remove: the admin's own role or membership stays as Melp set it.
    expect(
      (await asAda("UPDATE organization_membership SET role = 'partner_sales' WHERE user_id = $1", [ada])).rowCount,
    ).toBe(0);
    // The application role cannot delete memberships at all.
    await expect(asAda("DELETE FROM organization_membership WHERE user_id = $1", [ada])).rejects.toThrow(
      /permission denied/,
    );
    // Roles and their permissions are Melp's data: the application can only read them.
    await expect(asAda("INSERT INTO role (name, description) VALUES ('partner_owner', 'x')", [])).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      asAda("INSERT INTO permission_grant (role_name, permission) VALUES ('partner_sales', 'team.manage')", []),
    ).rejects.toThrow(/permission denied/);

    const roles = await db.owner.query<{ user_id: string; role: string }>(
      "SELECT user_id, role FROM organization_membership WHERE organization_id = $1 AND user_id IN ($2, $3, $4)",
      [openOrg, ada, sid, kim],
    );
    expect(new Map(roles.rows.map((r) => [r.user_id, r.role]))).toEqual(
      new Map([
        [ada, "partner_admin"],
        [sid, "partner_sales"],
      ]),
    );
  });
});

describe("subdomains (ADR 0012)", () => {
  it("gives every organization a unique DNS label made from its name", async () => {
    const rows = (
      await db.owner.query<{ slug: string }>(
        "INSERT INTO organization (name) VALUES ('ABC Partners Ltd.'), ('abc partners ltd'), ('Admin'), ('—') RETURNING slug",
      )
    ).rows.map((r) => r.slug);
    expect(rows).toEqual(["abc-partners-ltd", "abc-partners-ltd-2", "admin-2", "partner"]);
    expect((await db.owner.query("SELECT slug FROM organization WHERE id = $1", [openOrg])).rows).toEqual([
      { slug: "open-co" },
    ]);
  });

  it("refuses a label that is not a DNS label, or one already taken", async () => {
    await expect(db.owner.query("INSERT INTO organization (name, slug) VALUES ('X', 'Bad_Label')")).rejects.toThrow(
      /organization_slug_format/,
    );
    await expect(db.owner.query("INSERT INTO organization (name, slug) VALUES ('X', 'open-co')")).rejects.toThrow(
      /organization_slug_unique/,
    );
  });
});
