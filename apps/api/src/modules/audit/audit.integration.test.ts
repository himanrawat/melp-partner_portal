import "reflect-metadata";
import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AuditEventsResponseSchema } from "@melp/contracts";
import { createTestDatabase, type TestDatabase } from "@melp/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../../app.module.js";
import { configureApp } from "../../platform/http/configure-app.js";

let db: TestDatabase;
let app: INestApplication;
let base: string;
let orgA: string;
let orgB: string;
let adminCookie: string;
let salesCookie: string;

async function signUp(email: string): Promise<{ id: string; cookie: string }> {
  const res = await fetch(`${base}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost:3000" },
    body: JSON.stringify({ name: email, email, password: "correct horse battery" }),
  });
  expect(res.status).toBe(200);
  const id = (await db.auth.query<{ id: string }>("SELECT id FROM auth_user WHERE email = $1", [email])).rows[0]!.id;
  return { id, cookie: res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") };
}

beforeAll(async () => {
  db = await createTestDatabase();
  const orgs = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name) VALUES ('Fictional A'), ('Fictional B') RETURNING id",
  );
  [orgA, orgB] = orgs.rows.map((r) => r.id) as [string, string];
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = db.urls.app;
  process.env.AUTH_DATABASE_URL = db.urls.auth;
  process.env.BETTER_AUTH_SECRET = "audit-integration-secret-at-least-32-chars";
  process.env.PORTAL_ORIGIN = "http://localhost:3000";
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(0);
  base = (await app.getUrl()).replace("[::1]", "localhost");
  const admin = await signUp("audit-admin@example.test");
  const sales = await signUp("audit-sales@example.test");
  await db.owner.query(
    "INSERT INTO organization_membership (organization_id, user_id, role) VALUES ($1, $2, 'partner_admin'), ($1, $3, 'partner_sales')",
    [orgA, admin.id, sales.id],
  );
  const target = randomUUID();
  await db.owner.query(
    "INSERT INTO audit_event (organization_id, actor_user_id, action, target_type, target_id) VALUES ($1, $2, 'membership.changed', 'membership', $3), ($4, $2, 'membership.changed', 'membership', $3)",
    [orgA, admin.id, target, orgB],
  );
  const select = (cookie: string) => fetch(`${base}/me/active-organization`, {
    method: "PUT", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ organizationId: orgA }),
  });
  expect((await select(admin.cookie)).status).toBe(200);
  expect((await select(sales.cookie)).status).toBe(200);
  adminCookie = admin.cookie;
  salesCookie = sales.cookie;
});

afterAll(async () => { await app?.close(); await db?.drop(); });

describe("GET /audit-events", () => {
  it("returns redacted events for the active organization to its partner admin", async () => {
    const res = await fetch(`${base}/audit-events`, { headers: { cookie: adminCookie } });
    expect(res.status).toBe(200);
    const body = AuditEventsResponseSchema.parse(await res.json());
    expect(body.events).toHaveLength(1);
    expect(body.events[0]?.organizationId).toBe(orgA);
    expect(body.events[0]?.action).toBe("membership.changed");
  });

  it("denies a sales member and an anonymous caller", async () => {
    expect((await fetch(`${base}/audit-events`, { headers: { cookie: salesCookie } })).status).toBe(403);
    expect((await fetch(`${base}/audit-events`)).status).toBe(401);
  });
});
