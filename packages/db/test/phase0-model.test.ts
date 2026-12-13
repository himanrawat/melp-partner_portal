import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, inTransaction, type TestDatabase } from "../src/testing/index.js";

let db: TestDatabase;
let orgA: string;
let orgB: string;
let admin: string;
let sales: string;
let colleague: string;

beforeAll(async () => {
  db = await createTestDatabase();
  const orgs = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name) VALUES ('Fictional A'), ('Fictional B') RETURNING id",
  );
  [orgA, orgB] = orgs.rows.map((r) => r.id) as [string, string];
  const users = await db.auth.query<{ id: string }>(
    "INSERT INTO auth_user (name, email) VALUES ('Admin', 'phase0-admin@example.test'), ('Sales', 'phase0-sales@example.test'), ('Colleague', 'phase0-colleague@example.test') RETURNING id",
  );
  [admin, sales, colleague] = users.rows.map((r) => r.id) as [string, string, string];
  await db.owner.query(
    "INSERT INTO organization_membership (organization_id, user_id, role) VALUES ($1, $3, 'partner_admin'), ($2, $4, 'partner_sales'), ($1, $5, 'partner_sales')",
    [orgA, orgB, admin, sales, colleague],
  );
});

afterAll(async () => {
  await db?.drop();
});

describe("Phase 0 audit and calculation model", () => {
  it("forces RLS and denies auth and worker logins access to new records", async () => {
    const flags = await db.owner.query<{ relname: string; relforcerowsecurity: boolean }>(
      "SELECT relname, relforcerowsecurity FROM pg_class WHERE relname = ANY($1::text[]) ORDER BY relname",
      [["audit_event", "calculation", "calculation_rule", "rule_approval"]],
    );
    expect(flags.rows).toHaveLength(4);
    expect(flags.rows.every((r) => r.relforcerowsecurity)).toBe(true);
    await expect(db.auth.query("SELECT * FROM audit_event")).rejects.toThrow(/permission denied/);
    await expect(db.worker.query("SELECT * FROM calculation")).rejects.toThrow(/permission denied/);
    // Since migration 0027 melp_app may read approvals, but only inside a Melp staff transaction.
    expect((await db.app.query("SELECT * FROM rule_approval")).rows).toEqual([]);
  });

  it("stores application permissions separately from database roles", async () => {
    const roles = await db.app.query<{ name: string }>("SELECT name FROM role ORDER BY name");
    expect(roles.rows.map((r) => r.name)).toEqual([
      "partner_admin",
      "partner_finance",
      "partner_marketing",
      "partner_sales",
    ]);
    const grants = await db.app.query<{ role_name: string; permission: string }>(
      "SELECT role_name, permission FROM permission_grant ORDER BY role_name, permission",
    );
    expect(grants.rows).toEqual([
      { role_name: "partner_admin", permission: "audit.read" },
      // migration 0027: Deals & referrals
      { role_name: "partner_admin", permission: "deals.read" },
      { role_name: "partner_admin", permission: "deals.register" },
      { role_name: "partner_admin", permission: "team.manage" },
      // migration 0014: the Team page's read (GET /team)
      { role_name: "partner_admin", permission: "team.read" },
      { role_name: "partner_sales", permission: "deals.read" },
      { role_name: "partner_sales", permission: "deals.register" },
    ]);
    await expect(
      db.app.query("INSERT INTO permission_grant (role_name, permission) VALUES ('partner_sales', 'audit.read')"),
    ).rejects.toThrow(/permission denied/);
  });

  it("records only the current actor and organization and exposes events to its partner admin", async () => {
    const target = randomUUID();
    await inTransaction(db.app, { orgId: orgA, userId: admin, actorKind: "partner_member" }, (c) =>
      c.query(
        "INSERT INTO audit_event (organization_id, actor_user_id, action, target_type, target_id) VALUES ($1, $2, 'membership.changed', 'membership', $3)",
        [orgA, admin, target],
      ),
    );
    const own = await inTransaction(db.app, { orgId: orgA, userId: admin, actorKind: "partner_member" }, (c) =>
      c.query("SELECT action, target_id FROM audit_event"),
    );
    expect(own.rows).toEqual([{ action: "membership.changed", target_id: target }]);
    const other = await inTransaction(db.app, { orgId: orgB, userId: sales }, (c) =>
      c.query("SELECT id FROM audit_event"),
    );
    expect(other.rows).toEqual([]);
    await expect(
      inTransaction(db.app, { orgId: orgA, userId: admin, actorKind: "partner_member" }, (c) =>
        c.query(
          "INSERT INTO audit_event (organization_id, actor_user_id, action, target_type, target_id) VALUES ($1, $2, 'membership.changed', 'membership', $3)",
          [orgB, admin, target],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      inTransaction(db.app, { orgId: orgA, userId: admin, actorKind: "partner_member" }, (c) =>
        c.query(
          "INSERT INTO audit_event (organization_id, actor_user_id, action, target_type, target_id) VALUES ($1, $2, 'membership.changed', 'membership', $3)",
          [orgA, sales, target],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      inTransaction(db.app, { orgId: orgA, userId: admin }, (c) =>
        c.query(
          "INSERT INTO audit_event (organization_id, actor_user_id, action, target_type, target_id) VALUES ($1, $2, 'membership.changed', 'membership', $3)",
          [orgA, admin, target],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("records shared-token staff actions without a partner actor and denies forged staff facts", async () => {
    const target = randomUUID();
    await inTransaction(db.app, { actorKind: "melp_staff" }, (c) =>
      c.query(
        "INSERT INTO audit_event (organization_id, actor_kind, action, target_type, target_id) VALUES ($1, 'staff_token', 'request.accepted', 'user', $2)",
        [orgB, target],
      ),
    );
    const seen = await inTransaction(db.app, { orgId: orgB, userId: sales }, (c) =>
      c.query("SELECT id FROM audit_event WHERE target_id = $1", [target]),
    );
    expect(seen.rows).toEqual([]);
    const otherPartner = await inTransaction(db.app, { orgId: orgA, userId: admin }, (c) =>
      c.query("SELECT id FROM audit_event WHERE target_id = $1", [target]),
    );
    expect(otherPartner.rows).toEqual([]);
    await expect(
      inTransaction(db.app, { orgId: orgA, userId: admin }, (c) =>
        c.query(
          "INSERT INTO audit_event (organization_id, actor_kind, action, target_type, target_id) VALUES ($1, 'staff_token', 'request.accepted', 'user', $2)",
          [orgA, target],
        ),
      ),
    ).rejects.toThrow(/row-level security|audit_actor_consistent/);
    await expect(
      inTransaction(db.app, { actorKind: "melp_staff" }, (c) =>
        c.query(
          "INSERT INTO audit_event (organization_id, actor_user_id, action, target_type, target_id) VALUES ($1, $2, 'request.accepted', 'user', $3)",
          [orgA, admin, target],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("keeps audit and calculation evidence append-only", async () => {
    const audit = await db.owner.query<{ id: string }>(
      "INSERT INTO audit_event (organization_id, actor_user_id, action, target_type, target_id) VALUES ($1, $2, 'membership.changed', 'membership', $3) RETURNING id",
      [orgA, admin, randomUUID()],
    );
    await expect(db.owner.query("DELETE FROM audit_event WHERE id = $1", [audit.rows[0]!.id])).rejects.toThrow(
      /append-only/,
    );
    const calc = await inTransaction(db.app, { orgId: orgA, userId: admin }, (c) =>
      c.query<{ id: string }>(
        "INSERT INTO calculation (organization_id, source_event, lock_event, locked_at, inputs, steps, result_minor, currency, created_by) VALUES ($1, $2, 'quote.approved', now(), '{}', '[]', 100, 'USD', $3) RETURNING id",
        [orgA, `test:${randomUUID()}`, admin],
      ),
    );
    await expect(
      db.owner.query("UPDATE calculation SET result_minor = 200 WHERE id = $1", [calc.rows[0]!.id]),
    ).rejects.toThrow(/append-only/);
    const other = await inTransaction(db.app, { orgId: orgB, userId: sales }, (c) =>
      c.query("SELECT id FROM calculation"),
    );
    expect(other.rows).toEqual([]);
  });

  it("keeps private document metadata with its owner and organization-visible metadata within the tenant", async () => {
    const own = await inTransaction(db.app, { orgId: orgA, userId: admin }, (c) =>
      c.query<{ id: string }>(
        "INSERT INTO document_access_metadata (organization_id, owner_user_id, visibility) VALUES ($1, $2, 'private') RETURNING id",
        [orgA, admin],
      ),
    );
    const shared = await inTransaction(db.app, { orgId: orgA, userId: admin }, (c) =>
      c.query<{ id: string }>(
        "INSERT INTO document_access_metadata (organization_id, owner_user_id, visibility) VALUES ($1, $2, 'organization') RETURNING id",
        [orgA, admin],
      ),
    );
    const colleagueView = await inTransaction(db.app, { orgId: orgA, userId: colleague }, (c) =>
      c.query<{ id: string }>("SELECT id FROM document_access_metadata ORDER BY id"),
    );
    expect(colleagueView.rows).toEqual([{ id: shared.rows[0]!.id }]);
    const foreignView = await inTransaction(db.app, { orgId: orgB, userId: sales }, (c) =>
      c.query("SELECT id FROM document_access_metadata"),
    );
    expect(foreignView.rows).toEqual([]);
    await expect(
      inTransaction(db.app, { orgId: orgA, userId: admin }, (c) =>
        c.query(
          "INSERT INTO document_access_metadata (organization_id, owner_user_id, visibility) VALUES ($1, $2, 'private')",
          [orgB, admin],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      db.app.query("UPDATE document_access_metadata SET visibility = 'organization' WHERE id = $1", [own.rows[0]!.id]),
    ).rejects.toThrow(/permission denied/);
  });
});
