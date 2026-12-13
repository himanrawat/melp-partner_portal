import { randomUUID } from "node:crypto";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, inTransaction, type TestDatabase } from "../src/testing/index.js";

/**
 * Deals and referrals (B-4) under the real logins: a partner member reaches
 * only its own organization's rows and only through the columns granted;
 * Melp staff decide; one compensation owner per customer at any moment.
 * Every value here is a test fixture, not a Melp term.
 */
let db: TestDatabase;
let orgA: string;
let orgB: string;
let memberA: string;
let memberB: string;
let dealB: string;
let policyVersion: string;

const STAFF = { actorKind: "melp_staff" } as const;
const asMemberA = () => ({ orgId: orgA, userId: memberA, actorKind: "partner_member" });
const asMemberB = () => ({ orgId: orgB, userId: memberB, actorKind: "partner_member" });

const registerDeal = (c: pg.PoolClient, organizationId: string, createdBy: string, customer: string, extra = "") =>
  c
    .query<{ id: string }>(
      `INSERT INTO deal_registration
         (organization_id, customer_name, customer_website, customer_country, contact_name, contact_email,
          title, description, created_by ${extra ? ", status" : ""})
       VALUES ($1, $2, $3, 'ZZ', 'Test Contact', 'contact@example.test', 'Test deal', 'Test fixture', $4
               ${extra ? ", $5" : ""})
       RETURNING id`,
      extra ? [organizationId, customer, null, createdBy, extra] : [organizationId, customer, null, createdBy],
    )
    .then((r) => r.rows[0]!.id);

const protect = (c: pg.PoolClient, dealId: string, organizationId: string, from: string, to: string) =>
  c.query(
    `INSERT INTO deal_protection (organization_id, deal_registration_id, customer_key, starts_at, ends_at,
                                  extension_days, extensions_allowed, policy_version_id, staff_actor_id)
     SELECT $2, id, customer_key, $3::timestamptz, $4::timestamptz, 1, 1, $5, $6 FROM deal_registration WHERE id = $1`,
    [dealId, organizationId, from, to, policyVersion, randomUUID()],
  );

beforeAll(async () => {
  db = await createTestDatabase();
  const orgs = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name) VALUES ('Deals Partner A'), ('Deals Partner B') RETURNING id",
  );
  [orgA, orgB] = orgs.rows.map((r) => r.id) as [string, string];
  const users = await db.owner.query<{ id: string }>(
    "INSERT INTO auth_user (name, email) VALUES ('A', 'deals-a@example.test'), ('B', 'deals-b@example.test') RETURNING id",
  );
  [memberA, memberB] = users.rows.map((r) => r.id) as [string, string];
  await db.owner.query(
    `INSERT INTO organization_membership (organization_id, user_id, role)
     VALUES ($1, $3, 'partner_sales'), ($2, $4, 'partner_sales')`,
    [orgA, orgB, memberA, memberB],
  );
  dealB = await inTransaction(db.app, asMemberB(), (c) => registerDeal(c, orgB, memberB, "Customer of B"));
  policyVersion = await inTransaction(db.app, STAFF, async (c) => {
    const set = await c.query<{ id: string }>(
      "INSERT INTO rule_set (kind, scope_level, scope_key) VALUES ('deal_policy', 'program', 'test') RETURNING id",
    );
    const v = await c.query<{ id: string }>(
      `INSERT INTO rule_version (rule_set_id, version, status, schema_version, payload, created_by)
       VALUES ($1, 1, 'draft', 1, '{}', $2) RETURNING id`,
      [set.rows[0]!.id, randomUUID()],
    );
    return v.rows[0]!.id;
  });
});

afterAll(async () => {
  await db?.drop();
});

describe("a partner member", () => {
  it("registers a deal for its own organization, as itself, as submitted", async () => {
    const id = await inTransaction(db.app, asMemberA(), (c) => registerDeal(c, orgA, memberA, "Customer of A"));
    const row = await db.owner.query("SELECT status, customer_key FROM deal_registration WHERE id = $1", [id]);
    expect(row.rows[0]).toEqual({ status: "submitted", customer_key: "customer of a|ZZ" });
  });

  it("cannot register for another organization, as someone else, or already accepted", async () => {
    for (const [org, user, status] of [
      [orgB, memberA, ""],
      [orgA, memberB, ""],
      [orgA, memberA, "accepted"],
    ] as const) {
      await expect(
        inTransaction(db.app, asMemberA(), (c) => registerDeal(c, org, user, "Forged", status)),
      ).rejects.toThrow(/row-level security/);
    }
  });

  it("never sees another organization's deal, activity, decision or protection", async () => {
    await inTransaction(db.app, STAFF, async (c) => {
      await c.query(
        "INSERT INTO deal_activity (organization_id, deal_registration_id, event, actor_kind) VALUES ($1, $2, 'submitted', 'system')",
        [orgB, dealB],
      );
      await c.query(
        "INSERT INTO deal_decision (organization_id, deal_registration_id, decision, staff_actor_id) VALUES ($1, $2, 'accepted', $3)",
        [orgB, dealB, randomUUID()],
      );
    });
    const seen = await inTransaction(db.app, asMemberA(), async (c) => ({
      deal: (await c.query("SELECT 1 FROM deal_registration WHERE id = $1", [dealB])).rowCount,
      activity: (await c.query("SELECT 1 FROM deal_activity WHERE deal_registration_id = $1", [dealB])).rowCount,
      decision: (await c.query("SELECT 1 FROM deal_decision WHERE deal_registration_id = $1", [dealB])).rowCount,
    }));
    expect(seen).toEqual({ deal: 0, activity: 0, decision: 0 });
    const own = await inTransaction(db.app, asMemberB(), async (c) => ({
      activity: (await c.query("SELECT 1 FROM deal_activity WHERE deal_registration_id = $1", [dealB])).rowCount,
      decision: (await c.query("SELECT 1 FROM deal_decision WHERE deal_registration_id = $1", [dealB])).rowCount,
    }));
    expect(own).toEqual({ activity: 1, decision: 1 });
  });

  it("sees nothing as an applicant or with no actor", async () => {
    for (const ctx of [{ orgId: orgB, userId: memberB, actorKind: "partner_applicant" }, { orgId: orgB }]) {
      const rows = await inTransaction(db.app, ctx, (c) => c.query("SELECT 1 FROM deal_registration"));
      expect(rows.rowCount).toBe(0);
    }
  });

  it("cannot decide, protect or change a deal, and cannot write Melp's activity", async () => {
    const own = await inTransaction(db.app, asMemberB(), async (c) => ({
      status: (await c.query("UPDATE deal_registration SET status = 'accepted' WHERE id = $1", [dealB])).rowCount,
    }));
    expect(own.status).toBe(0);
    await expect(
      inTransaction(db.app, asMemberB(), (c) =>
        c.query("UPDATE deal_registration SET customer_name = 'changed' WHERE id = $1", [dealB]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      inTransaction(db.app, asMemberB(), (c) =>
        c.query(
          "INSERT INTO deal_decision (organization_id, deal_registration_id, decision, staff_actor_id) VALUES ($1, $2, 'accepted', $3)",
          [orgB, dealB, randomUUID()],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      inTransaction(db.app, asMemberB(), (c) => protect(c, dealB, orgB, "2030-01-01", "2030-02-01")),
    ).rejects.toThrow(/row-level security/);
    await expect(
      inTransaction(db.app, asMemberB(), (c) =>
        c.query(
          "INSERT INTO deal_activity (organization_id, deal_registration_id, event, actor_kind, staff_actor_id) VALUES ($1, $2, 'accepted', 'melp', $3)",
          [orgB, dealB, randomUUID()],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("keeps favorites to the person who set them", async () => {
    await inTransaction(db.app, asMemberB(), (c) =>
      c.query("INSERT INTO deal_favorite (organization_id, user_id, deal_registration_id) VALUES ($1, $2, $3)", [
        orgB,
        memberB,
        dealB,
      ]),
    );
    await expect(
      inTransaction(db.app, asMemberA(), (c) =>
        c.query("INSERT INTO deal_favorite (organization_id, user_id, deal_registration_id) VALUES ($1, $2, $3)", [
          orgB,
          memberB,
          dealB,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
    const seen = await inTransaction(db.app, asMemberA(), (c) => c.query("SELECT 1 FROM deal_favorite"));
    expect(seen.rowCount).toBe(0);
  });

  it("registers a referral for its own organization only", async () => {
    const insert = (org: string) => (c: pg.PoolClient) =>
      c.query(
        `INSERT INTO referral (organization_id, customer_name, customer_country, contact_name, contact_email, created_by)
         VALUES ($1, 'Referred', 'ZZ', 'Test Contact', 'contact@example.test', $2)`,
        [org, memberA],
      );
    await inTransaction(db.app, asMemberA(), insert(orgA));
    await expect(inTransaction(db.app, asMemberA(), insert(orgB))).rejects.toThrow(/row-level security/);
    const seenByB = await inTransaction(db.app, asMemberB(), (c) => c.query("SELECT 1 FROM referral"));
    expect(seenByB.rowCount).toBe(0);
  });
});

describe("one compensation owner per customer", () => {
  it("refuses a second active protection for the same customer over the same period, whichever partner", async () => {
    const [first, second] = await inTransaction(db.app, STAFF, async (c) => [
      await registerDeal(c, orgA, memberA, "Shared Customer"),
      await registerDeal(c, orgB, memberB, " shared customer "),
    ]);
    await inTransaction(db.app, STAFF, (c) => protect(c, first, orgA, "2030-01-01", "2030-04-01"));
    await expect(
      inTransaction(db.app, STAFF, (c) => protect(c, second, orgB, "2030-03-01", "2030-06-01")),
    ).rejects.toThrow(/deal_protection_one_owner/);
    // Back to back is not an overlap: the periods are half-open.
    await inTransaction(db.app, STAFF, (c) => protect(c, second, orgB, "2030-04-01", "2030-06-01"));
  });

  it("allows a new owner once the earlier protection is released", async () => {
    const [first, second] = await inTransaction(db.app, STAFF, async (c) => [
      await registerDeal(c, orgA, memberA, "Released Customer"),
      await registerDeal(c, orgB, memberB, "Released Customer"),
    ]);
    await inTransaction(db.app, STAFF, async (c) => {
      await protect(c, first, orgA, "2031-01-01", "2031-04-01");
      await c.query("UPDATE deal_protection SET state = 'released' WHERE deal_registration_id = $1", [first]);
      await protect(c, second, orgB, "2031-02-01", "2031-05-01");
    });
  });
});

describe("Action Center items", () => {
  it("are written by melp_notify and read by the organization's members only", async () => {
    await db.notify.query(
      `INSERT INTO action_item (organization_id, type, kind, owner, params, subject, source_event_id)
       VALUES ($1, 'deals.awaiting_decision', 'waiting', '{"kind":"melp"}', '{}', $2, $3)`,
      [orgB, dealB, randomUUID()],
    );
    const b = await inTransaction(db.app, asMemberB(), (c) => c.query("SELECT 1 FROM action_item"));
    const a = await inTransaction(db.app, asMemberA(), (c) => c.query("SELECT 1 FROM action_item"));
    expect([b.rowCount, a.rowCount]).toEqual([1, 0]);
    await expect(
      inTransaction(db.app, asMemberB(), (c) =>
        c.query(
          `INSERT INTO action_item (organization_id, type, kind, owner, params, subject, source_event_id)
           VALUES ($1, 'deals.awaiting_decision', 'waiting', '{}', '{}', 'x', $2)`,
          [orgB, randomUUID()],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("keeps melp_notify away from deals and the ledger", async () => {
    for (const sql of ["SELECT 1 FROM deal_registration", "SELECT 1 FROM posting", "SELECT 1 FROM organization"]) {
      await expect(db.notify.query(sql)).rejects.toThrow(/permission denied/);
    }
  });
});
