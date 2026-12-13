import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { TeamResponseSchema } from "@melp/contracts/draft";
import { createTestDatabase, type TestDatabase } from "@melp/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../../app.module.js";
import { createSignedInAccount } from "../../test-fixtures/accounts.js";
import { configureApp } from "../../platform/http/configure-app.js";

const PORTAL = "http://localhost:3000";
const PASSWORD = "correct horse battery";

let db: TestDatabase;
let app: INestApplication;
let base: string;
let orgA: string;
let orgB: string;
let adminCookie: string;
let salesCookie: string;
let noOrgCookie: string;
let otherCookie: string;
let adminId: string;
let teammateId: string;
let otherMemberId: string;

async function call(path: string, init: { method?: string; body?: unknown; cookie?: string } = {}) {
  const headers: Record<string, string> = { origin: PORTAL };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.cookie) headers.cookie = init.cookie;
  const res = await fetch(`${base}${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await res.text();
  return { res, body: text ? JSON.parse(text) : undefined };
}

const signUp = (email: string, name: string) => createSignedInAccount(app, base, { email, name });

async function addMember(org: string, user: string, role: string): Promise<string> {
  const result = await db.owner.query<{ id: string }>(
    "INSERT INTO organization_membership (organization_id, user_id, role) VALUES ($1, $2, $3) RETURNING id",
    [org, user, role],
  );
  return result.rows[0]!.id;
}

beforeAll(async () => {
  db = await createTestDatabase();
  const organizations = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name) VALUES ('Northwind'), ('Quayside') RETURNING id",
  );
  [orgA, orgB] = organizations.rows.map((row) => row.id) as [string, string];
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = db.urls.app;
  process.env.AUTH_DATABASE_URL = db.urls.auth;
  process.env.BETTER_AUTH_SECRET = "integration-test-secret-at-least-32-chars";
  process.env.PORTAL_ORIGIN = PORTAL;
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(0);
  base = (await app.getUrl()).replace("[::1]", "localhost");

  const admin = await signUp("admin@northwind.example", "Admin");
  const teammate = await signUp("teammate@northwind.example", "Teammate");
  const other = await signUp("other@quayside.example", "Other");
  const noOrg = await signUp("waiting@example.com", "Waiting");
  adminId = await addMember(orgA, admin.id, "partner_admin");
  teammateId = await addMember(orgA, teammate.id, "partner_sales");
  otherMemberId = await addMember(orgB, other.id, "partner_admin");
  adminCookie = admin.cookie;
  salesCookie = teammate.cookie;
  otherCookie = other.cookie;
  noOrgCookie = noOrg.cookie;
  for (const [cookie, organizationId] of [
    [adminCookie, orgA],
    [salesCookie, orgA],
    [otherCookie, orgB],
  ]) {
    const switched = await call("/me/active-organization", { method: "PUT", body: { organizationId }, cookie });
    expect(switched.res.status).toBe(200);
  }
});

afterAll(async () => {
  await app?.close();
  await db?.drop();
});

describe("GET /team", () => {
  it("returns active members of the active organization with membership IDs and a contract-valid response", async () => {
    const { res, body } = await call("/team", { cookie: adminCookie });
    expect(res.status).toBe(200);
    const team = TeamResponseSchema.parse(body);
    expect(team.members.map((member) => member.id)).toEqual(expect.arrayContaining([adminId, teammateId]));
    expect(team.members).toHaveLength(2);
    expect(team.members.map((member) => member.name)).toEqual(expect.arrayContaining(["Admin", "Teammate"]));
    expect(team.members.map((member) => member.id)).not.toContain(otherMemberId);
    expect(team.joinRequests).toEqual([]);
    expect(Date.parse(team.refreshedAt)).toBeLessThanOrEqual(Date.now());
  });

  it("never returns another organization's members", async () => {
    const { body } = await call("/team", { cookie: otherCookie });
    expect(TeamResponseSchema.parse(body).members.map((member) => member.id)).toEqual([otherMemberId]);
  });

  it("excludes Melp staff roles by the membership role constraint", async () => {
    const staff = await signUp("staff@melp.example", "Staff");
    await expect(addMember(orgA, staff.id, "melp_program_admin")).rejects.toMatchObject({ code: "23514" });
    const { body } = await call("/team", { cookie: adminCookie });
    const team = TeamResponseSchema.parse(body);
    expect(team.members.map((member) => member.email)).not.toContain("staff@melp.example");
  });

  it("returns 401 without a session", async () => {
    const { res, body } = await call("/team");
    expect(res.status).toBe(401);
    expect(body.error.code).toBe("unauthenticated");
  });

  it("returns 403 without an active organization or the team permission", async () => {
    for (const cookie of [noOrgCookie, salesCookie]) {
      const { res, body } = await call("/team", { cookie });
      expect(res.status).toBe(403);
      expect(body.error.code).toBe("forbidden");
    }
  });

  it("acts for an admin's only organization when the session has not chosen one", async () => {
    const { res } = await call("/api/auth/sign-in/email", {
      method: "POST",
      body: { email: "admin@northwind.example", password: PASSWORD },
    });
    expect(res.status).toBe(200);
    const cookie = res.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    expect((await call("/me", { cookie })).body.activeOrganization).toMatchObject({ name: expect.any(String) });
    expect((await call("/team", { cookie })).res.status).toBe(200);
  });

  it("asks someone in two organizations to choose first", async () => {
    const other = (
      await db.owner.query<{ id: string }>("INSERT INTO organization (name) VALUES ('Second Partner Co') RETURNING id")
    ).rows[0]!.id;
    const user = (
      await db.owner.query<{ user_id: string }>("SELECT user_id FROM organization_membership WHERE id = $1", [adminId])
    ).rows[0]!.user_id;
    await db.owner.query(
      "INSERT INTO organization_membership (organization_id, user_id, role) VALUES ($1, $2, 'partner_sales')",
      [other, user],
    );
    try {
      const { res } = await call("/api/auth/sign-in/email", {
        method: "POST",
        body: { email: "admin@northwind.example", password: PASSWORD },
      });
      const cookie = res.headers
        .getSetCookie()
        .map((value) => value.split(";")[0])
        .join("; ");
      expect((await call("/me", { cookie })).body.activeOrganization).toBeNull();
      const team = await call("/team", { cookie });
      expect(team.res.status).toBe(403);
      expect(team.body.error.message).toBe("Choose an organization first.");
    } finally {
      await db.owner.query("DELETE FROM organization_membership WHERE organization_id = $1", [other]);
      await db.owner.query("DELETE FROM organization WHERE id = $1", [other]);
    }
  });

  it("returns 403 as soon as the active membership is removed", async () => {
    await db.owner.query("UPDATE organization_membership SET status = 'removed' WHERE id = $1", [adminId]);
    try {
      const { res, body } = await call("/team", { cookie: adminCookie });
      expect(res.status).toBe(403);
      expect(body.error.code).toBe("forbidden");
    } finally {
      await db.owner.query("UPDATE organization_membership SET status = 'active' WHERE id = $1", [adminId]);
    }
  });

  it("never exposes a removed member", async () => {
    await db.owner.query("UPDATE organization_membership SET status = 'removed' WHERE id = $1", [teammateId]);
    try {
      const { body } = await call("/team", { cookie: adminCookie });
      expect(TeamResponseSchema.parse(body).members.map((member) => member.id)).toEqual([adminId]);
    } finally {
      await db.owner.query("UPDATE organization_membership SET status = 'active' WHERE id = $1", [teammateId]);
    }
  });
});
