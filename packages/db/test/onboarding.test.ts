import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, inTransaction, type TestDatabase } from "../src/testing/index.js";

/**
 * The partner application (ADR 0011): an organization's admin, pending or
 * active, fills it in while it is a draft; nobody else writes it, and other
 * organizations never see it.
 */
let db: TestDatabase;
let pendingOrg: string;
let otherOrg: string;
let pam: string; // pending admin of pendingOrg
let sam: string; // active sales member of otherOrg
let oli: string; // active admin of otherOrg

const ANSWERS = JSON.stringify({ contact: {}, company: {}, partnership: {} });

beforeAll(async () => {
  db = await createTestDatabase();
  const orgs = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name) VALUES ('Pending Co'), ('Other Co') RETURNING id",
  );
  [pendingOrg, otherOrg] = orgs.rows.map((r) => r.id) as [string, string];
  const users = await db.auth.query<{ id: string }>(
    "INSERT INTO auth_user (name, email) VALUES ('Pam', 'pam@p.example'), ('Sam', 'sam@o.example'), ('Oli', 'oli@o.example') RETURNING id",
  );
  [pam, sam, oli] = users.rows.map((r) => r.id) as [string, string, string];
  await db.owner.query(
    `INSERT INTO organization_membership (organization_id, user_id, role, status)
     VALUES ($1, $3, 'partner_admin', 'pending'), ($2, $4, 'partner_sales', 'active'), ($2, $5, 'partner_admin', 'active')`,
    [pendingOrg, otherOrg, pam, sam, oli],
  );
  await db.owner.query("INSERT INTO partner_application (organization_id) VALUES ($1), ($2)", [pendingOrg, otherOrg]);
});

afterAll(async () => {
  await db?.drop();
});

const applicant = (userId: string, orgId: string) => ({ userId, orgId, actorKind: "partner_applicant" });

describe("partner application (ADR 0011)", () => {
  it("lets a pending admin read and edit their own organization's draft", async () => {
    const seen = await inTransaction(db.app, { userId: pam }, (c) =>
      c.query("SELECT organization_id FROM partner_application"),
    );
    expect(seen.rows).toEqual([{ organization_id: pendingOrg }]);
    const changed = await inTransaction(db.app, applicant(pam, pendingOrg), (c) =>
      c.query(`UPDATE partner_application SET draft = '{"contact":{"firstName":"Pam"}}' WHERE organization_id = $1`, [
        pendingOrg,
      ]),
    );
    expect(changed.rowCount).toBe(1);
  });

  it("lets the admin submit, then never change it again or approve it", async () => {
    await inTransaction(db.app, applicant(oli, otherOrg), (c) =>
      c.query(
        "UPDATE partner_application SET status = 'submitted', answers = $2, track = 'referral' WHERE organization_id = $1",
        [otherOrg, ANSWERS],
      ),
    );
    const again = await inTransaction(db.app, applicant(oli, otherOrg), (c) =>
      c.query("UPDATE partner_application SET draft = '{}' WHERE organization_id = $1", [otherOrg]),
    );
    expect(again.rowCount).toBe(0);
    await expect(
      inTransaction(db.app, applicant(pam, pendingOrg), (c) =>
        c.query(
          "UPDATE partner_application SET status = 'approved', answers = $2, track = 'referral' WHERE organization_id = $1",
          [pendingOrg, ANSWERS],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("keeps other organizations and other roles out", async () => {
    const otherAdmin = await inTransaction(db.app, applicant(pam, otherOrg), (c) =>
      c.query("UPDATE partner_application SET draft = '{}' WHERE organization_id = $1", [otherOrg]),
    );
    expect(otherAdmin.rowCount).toBe(0);
    const sales = await inTransaction(db.app, applicant(sam, otherOrg), (c) =>
      c.query("UPDATE partner_application SET draft = '{}' WHERE organization_id = $1", [otherOrg]),
    );
    expect(sales.rowCount).toBe(0);
    // A plain partner-member transaction (not the onboarding one) cannot write it either.
    const member = await inTransaction(db.app, { userId: oli, orgId: otherOrg, actorKind: "partner_member" }, (c) =>
      c.query("UPDATE partner_application SET draft = '{}' WHERE organization_id = $1", [otherOrg]),
    );
    expect(member.rowCount).toBe(0);
  });

  it("lets active members read their organization's progress, and nobody delete it", async () => {
    const read = await inTransaction(db.app, { userId: sam, orgId: otherOrg, actorKind: "partner_member" }, (c) =>
      c.query("SELECT status FROM partner_application"),
    );
    expect(read.rows).toEqual([{ status: "submitted" }]);
    await expect(
      inTransaction(db.app, { actorKind: "melp_staff" }, (c) =>
        c.query("DELETE FROM partner_application WHERE organization_id = $1", [pendingOrg]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("lets Melp staff read and approve any application", async () => {
    const all = await inTransaction(db.app, { actorKind: "melp_staff" }, (c) =>
      c.query("SELECT organization_id FROM partner_application"),
    );
    expect(all.rowCount).toBe(2);
    await inTransaction(db.app, { actorKind: "melp_staff" }, (c) =>
      c.query("UPDATE partner_application SET status = 'approved', decided_at = now() WHERE organization_id = $1", [
        otherOrg,
      ]),
    );
    expect(
      (await db.owner.query("SELECT status FROM partner_application WHERE organization_id = $1", [otherOrg])).rows,
    ).toEqual([{ status: "approved" }]);
  });

  it("lets an admin Melp already accepted submit straight to approved", async () => {
    const [ada] = (
      await db.auth.query<{ id: string }>(
        "INSERT INTO auth_user (name, email) VALUES ('Ada', 'ada@a2.example') RETURNING id",
      )
    ).rows.map((r) => r.id);
    const [org] = (
      await db.owner.query<{ id: string }>("INSERT INTO organization (name) VALUES ('Accepted Co') RETURNING id")
    ).rows.map((r) => r.id);
    await db.owner.query(
      "INSERT INTO organization_membership (organization_id, user_id, role, status) VALUES ($1, $2, 'partner_admin', 'active')",
      [org, ada],
    );
    await db.owner.query("INSERT INTO partner_application (organization_id) VALUES ($1)", [org]);
    const done = await inTransaction(db.app, applicant(ada!, org!), (c) =>
      c.query(
        "UPDATE partner_application SET status = 'approved', answers = $2, track = 'referral', decided_at = now() WHERE organization_id = $1",
        [org, ANSWERS],
      ),
    );
    expect(done.rowCount).toBe(1);
  });

  it("requires answers exactly when submitted", async () => {
    await expect(
      db.owner.query("UPDATE partner_application SET status = 'submitted' WHERE organization_id = $1", [pendingOrg]),
    ).rejects.toThrow(/partner_application_answers_when_submitted/);
  });

  it("lets a self sign-up create only its own organization's draft", async () => {
    const [nia] = (
      await db.auth.query<{ id: string }>(
        "INSERT INTO auth_user (name, email) VALUES ('Nia', 'nia@n.example') RETURNING id",
      )
    ).rows.map((r) => r.id);
    const [newOrg] = (
      await db.owner.query<{ id: string }>("INSERT INTO organization (name) VALUES ('Nia Co') RETURNING id")
    ).rows.map((r) => r.id);
    await inTransaction(db.app, { userId: nia!, actorKind: "partner_signup" }, async (c) => {
      await c.query(
        "INSERT INTO organization_membership (organization_id, user_id, role, status) VALUES ($1, $2, 'partner_admin', 'pending')",
        [newOrg, nia],
      );
      await c.query("INSERT INTO partner_application (organization_id) VALUES ($1)", [newOrg]);
    });
    const [org3] = (
      await db.owner.query<{ id: string }>("INSERT INTO organization (name) VALUES ('Not Nia Co') RETURNING id")
    ).rows.map((r) => r.id);
    await expect(
      inTransaction(db.app, { userId: nia!, actorKind: "partner_signup" }, (c) =>
        c.query("INSERT INTO partner_application (organization_id) VALUES ($1)", [org3]),
      ),
    ).rejects.toThrow(/row-level security/);
  });
});
