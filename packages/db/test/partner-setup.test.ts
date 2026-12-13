import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, inTransaction, type TestDatabase } from "../src/testing/index.js";

/**
 * The partner agreement and payout details (ADR 0013): the accepted admin
 * accepts the agreement once, every member reads it; admins and finance
 * members send payout details, nobody else sees them, and only Melp staff
 * verify or reject them.
 */
let db: TestDatabase;
let org: string;
let otherOrg: string;
let ada: string; // active admin
let fay: string; // active finance member
let sid: string; // active sales member
let pat: string; // pending admin of otherOrg (Melp hasn't accepted it)

beforeAll(async () => {
  db = await createTestDatabase();
  const orgs = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name) VALUES ('Setup Co'), ('Waiting Co') RETURNING id",
  );
  [org, otherOrg] = orgs.rows.map((r) => r.id) as [string, string];
  const users = await db.auth.query<{ id: string }>(
    "INSERT INTO auth_user (name, email) VALUES ('Ada', 'ada@setup.example'), ('Fay', 'fay@setup.example'), ('Sid', 'sid@setup.example'), ('Pat', 'pat@waiting.example') RETURNING id",
  );
  [ada, fay, sid, pat] = users.rows.map((r) => r.id) as [string, string, string, string];
  await db.owner.query(
    `INSERT INTO organization_membership (organization_id, user_id, role, status)
     VALUES ($1, $3, 'partner_admin', 'active'), ($1, $4, 'partner_finance', 'active'), ($1, $5, 'partner_sales', 'active'),
            ($2, $6, 'partner_admin', 'pending')`,
    [org, otherOrg, ada, fay, sid, pat],
  );
});

afterAll(async () => {
  await db?.drop();
});

const applicant = (userId: string, orgId: string) => ({ userId, orgId, actorKind: "partner_applicant" });
const member = (userId: string, orgId: string) => ({ userId, orgId, actorKind: "partner_member" });
const staff = { actorKind: "melp_staff" };

const ACCEPT = `INSERT INTO partner_agreement (organization_id, version, legal_name, address, city, postal_code, signer_name, signer_title, accepted_by)
  VALUES ($1, 'v1', 'Setup Co Ltd', '1 High St', 'London', 'N1 1AA', 'Ada', 'CEO', $2)`;
const SEND = `INSERT INTO partner_payout (organization_id, status, tax_id, account_holder, account, bank_code, submitted_at, submitted_by)
  VALUES ($1, 'in_review', 'GB123', 'Setup Co Ltd', 'GB29NWBK60161331926819', 'NWBKGB2L', now(), $2)`;

describe("partner agreement (ADR 0013)", () => {
  it("is accepted only by an admin Melp has accepted, in their own onboarding", async () => {
    await expect(
      inTransaction(db.app, applicant(pat, otherOrg), (c) => c.query(ACCEPT, [otherOrg, pat])),
    ).rejects.toThrow(/row-level security/);
    await expect(inTransaction(db.app, member(sid, org), (c) => c.query(ACCEPT, [org, sid]))).rejects.toThrow(
      /row-level security/,
    );
    await inTransaction(db.app, applicant(ada, org), (c) => c.query(ACCEPT, [org, ada]));
  });

  it("is read by every member and never changed", async () => {
    const seen = await inTransaction(db.app, member(sid, org), (c) =>
      c.query("SELECT signer_name FROM partner_agreement"),
    );
    expect(seen.rows).toEqual([{ signer_name: "Ada" }]);
    await expect(
      inTransaction(db.app, applicant(ada, org), (c) => c.query("UPDATE partner_agreement SET version = 'v2'")),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("payout details (ADR 0013)", () => {
  it("can be put off for later, then sent by a finance member", async () => {
    await inTransaction(db.app, applicant(ada, org), (c) =>
      c.query("INSERT INTO partner_payout (organization_id, status) VALUES ($1, 'deferred')", [org]),
    );
    await inTransaction(db.app, member(fay, org), (c) =>
      c.query(
        `UPDATE partner_payout SET status = 'in_review', tax_id = 'GB123', account_holder = 'Setup Co Ltd',
        account = 'GB29NWBK60161331926819', bank_code = 'NWBKGB2L', submitted_at = now(), submitted_by = $1`,
        [fay],
      ),
    );
  });

  it("is hidden from other roles and other organizations", async () => {
    expect(
      (await inTransaction(db.app, member(sid, org), (c) => c.query("SELECT account FROM partner_payout"))).rowCount,
    ).toBe(0);
    expect(
      (await inTransaction(db.app, member(fay, org), (c) => c.query("SELECT account FROM partner_payout"))).rowCount,
    ).toBe(1);
    await expect(
      inTransaction(db.app, applicant(pat, otherOrg), (c) => c.query(SEND, [otherOrg, pat])),
    ).rejects.toThrow(/row-level security/);
  });

  it("lets the admin see their own setup before choosing an organization (GET /me's gate)", async () => {
    const noOrg = (userId: string) => ({ userId, actorKind: "partner_member" });
    const seen = await inTransaction(db.app, noOrg(ada), async (c) => ({
      agreement: (await c.query("SELECT organization_id FROM partner_agreement")).rowCount,
      payout: (await c.query("SELECT organization_id FROM partner_payout")).rowCount,
    }));
    expect(seen).toEqual({ agreement: 1, payout: 1 });
    const bySales = await inTransaction(db.app, noOrg(sid), (c) =>
      c.query("SELECT organization_id FROM partner_payout"),
    );
    expect(bySales.rowCount).toBe(0);
  });

  it("is verified only by Melp", async () => {
    await expect(
      inTransaction(db.app, member(ada, org), (c) =>
        c.query("UPDATE partner_payout SET status = 'verified', decided_at = now()"),
      ),
    ).rejects.toThrow(/row-level security/);
    await inTransaction(db.app, staff, (c) =>
      c.query("UPDATE partner_payout SET status = 'verified', decided_at = now() WHERE organization_id = $1", [org]),
    );
    const row = await inTransaction(db.app, member(ada, org), (c) => c.query("SELECT status FROM partner_payout"));
    expect(row.rows).toEqual([{ status: "verified" }]);
  });

  it("keeps details and status consistent", async () => {
    await expect(
      inTransaction(db.app, staff, (c) =>
        c.query("UPDATE partner_payout SET status = 'rejected' WHERE organization_id = $1", [org]),
      ),
    ).rejects.toThrow(/partner_payout_reason_when_rejected/);
    await expect(
      inTransaction(db.app, staff, (c) =>
        c.query("UPDATE partner_payout SET account = NULL WHERE organization_id = $1", [org]),
      ),
    ).rejects.toThrow(/partner_payout_details_when_sent/);
  });
});
