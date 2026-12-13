import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { ActionsResponseSchema } from "@melp/contracts";
import { createTestDatabase, type TestDatabase } from "@melp/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../../app.module.js";
import { createSignedInAccount, TEST_PORTAL } from "../../test-fixtures/accounts.js";
import { configureApp } from "../../platform/http/configure-app.js";

let db: TestDatabase;
let app: INestApplication;
let base: string;
let memberCookie: string;
let noOrgCookie: string;
let removedCookie: string;

async function get(path: string, cookie?: string) {
  const headers: Record<string, string> = { origin: TEST_PORTAL };
  if (cookie) headers.cookie = cookie;
  const res = await fetch(`${base}${path}`, { headers });
  const text = await res.text();
  return { res, body: text ? JSON.parse(text) : undefined };
}

beforeAll(async () => {
  db = await createTestDatabase();
  const orgs = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name) VALUES ('Northwind') RETURNING id",
  );
  const orgId = orgs.rows[0]!.id;
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = db.urls.app;
  process.env.AUTH_DATABASE_URL = db.urls.auth;
  process.env.BETTER_AUTH_SECRET = "integration-test-secret-at-least-32-chars";
  process.env.PORTAL_ORIGIN = TEST_PORTAL;
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(0);
  base = (await app.getUrl()).replace("[::1]", "localhost");

  const member = await createSignedInAccount(app, base, { email: "sales@northwind.example", name: "Sales" });
  const removed = await createSignedInAccount(app, base, { email: "gone@northwind.example", name: "Gone" });
  const noOrg = await createSignedInAccount(app, base, { email: "waiting@example.com", name: "Waiting" });
  await db.owner.query(
    "INSERT INTO organization_membership (organization_id, user_id, role, status) VALUES ($1, $2, 'partner_sales', 'active'), ($1, $3, 'partner_sales', 'removed')",
    [orgId, member.id, removed.id],
  );
  memberCookie = member.cookie;
  removedCookie = removed.cookie;
  noOrgCookie = noOrg.cookie;
});

afterAll(async () => {
  await app?.close();
  await db?.drop();
});

describe("GET /actions", () => {
  it("returns an empty, contract-valid Action Center for an active member", async () => {
    const before = Date.now();
    const { res, body } = await get("/actions", memberCookie);
    expect(res.status).toBe(200);
    const actions = ActionsResponseSchema.parse(body);
    expect(actions.items).toEqual([]);
    expect(Date.parse(actions.refreshedAt)).toBeGreaterThanOrEqual(before - 1000);
  });

  it("returns 401 without a session", async () => {
    const { res, body } = await get("/actions");
    expect(res.status).toBe(401);
    expect(body.error.code).toBe("unauthenticated");
  });

  it("returns 403 without an organization or after removal from it", async () => {
    for (const cookie of [noOrgCookie, removedCookie]) {
      const { res, body } = await get("/actions", cookie);
      expect(res.status).toBe(403);
      expect(body.error.code).toBe("forbidden");
    }
  });
});
