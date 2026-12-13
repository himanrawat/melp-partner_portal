import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { schema } from "@melp/db";
import { createTestDatabase, type TestDatabase } from "@melp/db/testing";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../../app.module.js";
import { AUTH_POOL } from "../../platform/auth/auth.js";
import { assertAuthLogin } from "../../platform/auth/auth-login.js";
import { Database } from "../../platform/database/database.js";
import { UnsafeDatabaseLoginError } from "../../platform/database/login-inspection.js";
import { configureApp } from "../../platform/http/configure-app.js";
import { createSignedInAccount } from "../../test-fixtures/accounts.js";
import { IdentityService } from "./identity.service.js";

/**
 * Email + password sign-in end to end (ADR 0008): Better Auth's routes, the
 * session guard and /me, against a migrated database with the real logins.
 */
const PORTAL = "http://localhost:3000";
const PASSWORD = "correct horse battery";

let db: TestDatabase;
let app: INestApplication;
let base: string;
let orgA: string;
let orgB: string;

/** Calls the API like the portal does: from the portal origin, with the session cookie. */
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

/** The cookie header a browser would send back after this response. */
const cookieFrom = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

/** Self sign-up (POST /sign-up): each email's domain becomes a new pending organization. */
async function signUp(email: string, name: string) {
  const { res } = await call("/sign-up", {
    method: "POST",
    body: { email, password: PASSWORD, name, company: `${name} Co` },
  });
  expect(res.status).toBe(200);
  return cookieFrom(res);
}

beforeAll(async () => {
  db = await createTestDatabase();
  const orgs = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name) VALUES ('Northwind Systems'), ('Quayside Studios') RETURNING id",
  );
  [orgA, orgB] = orgs.rows.map((r) => r.id) as [string, string];
  await db.owner.query(
    "INSERT INTO deal_registration (organization_id, customer_name) VALUES ($1, 'Customer of A'), ($2, 'Customer of B')",
    [orgA, orgB],
  );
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
});

afterAll(async () => {
  await app?.close();
  await db?.drop();
});

describe("sign-up and sign-in", () => {
  it("signs a new user up, starts a session and shows them as pending approval", async () => {
    const cookie = await signUp("priya@northwind.example", "Priya Raman");
    const session = await call("/api/auth/get-session", { cookie });
    expect(session.res.status).toBe(200);
    expect(session.body).toMatchObject({
      user: { email: "priya@northwind.example" },
      session: { id: expect.any(String) },
    });
    const { res, body } = await call("/me", { cookie });
    expect(res.status).toBe(200);
    expect(body).toEqual({
      user: {
        id: expect.any(String),
        email: "priya@northwind.example",
        name: "Priya Raman",
        approvalStatus: "pending",
        mustChangePassword: false,
        onboardingRequired: true,
      },
      activeOrganization: null,
      joinRequest: null,
    });
  });

  it("stores the password hashed, in identity_link, never in plain text", async () => {
    const row = await db.auth.query<{ password: string; provider_id: string }>(
      "SELECT l.password, l.provider_id FROM identity_link l JOIN auth_user u ON u.id = l.user_id WHERE u.email = $1",
      ["priya@northwind.example"],
    );
    expect(row.rows[0]!.provider_id).toBe("credential");
    expect(row.rows[0]!.password).not.toContain(PASSWORD);
  });

  it("ignores an approval status sent at sign-up", async () => {
    await call("/sign-up", {
      method: "POST",
      body: {
        email: "sneaky@example.com",
        password: PASSWORD,
        name: "Sneaky",
        company: "Sneaky Co",
        approvalStatus: "approved",
      },
    });
    const row = await db.auth.query("SELECT approval_status FROM auth_user WHERE email = 'sneaky@example.com'");
    expect(row.rows.map((r) => r.approval_status)).not.toContain("approved");
  });

  it("refuses a wrong password and accepts the right one", async () => {
    const wrong = await call("/api/auth/sign-in/email", {
      method: "POST",
      body: { email: "priya@northwind.example", password: "not the password" },
    });
    expect(wrong.res.status).toBe(401);
    const right = await call("/api/auth/sign-in/email", {
      method: "POST",
      body: { email: "priya@northwind.example", password: PASSWORD },
    });
    expect(right.res.status).toBe(200);
    expect((await call("/me", { cookie: cookieFrom(right.res) })).res.status).toBe(200);
  });

  it("ends the session on sign-out", async () => {
    const cookie = await signUp("daniel@okafor.example", "Daniel Okafor");
    expect((await call("/me", { cookie })).res.status).toBe(200);
    const out = await call("/api/auth/sign-out", { method: "POST", cookie });
    expect(out.res.status).toBe(200);
    expect((await call("/me", { cookie })).res.status).toBe(401);
  });
});

describe("the session guard", () => {
  it("answers 401 with the standard error body without a session", async () => {
    const { res, body } = await call("/me");
    expect(res.status).toBe(401);
    expect(body.error.code).toBe("unauthenticated");
  });

  it("answers 401 for a forged cookie", async () => {
    const { res } = await call("/me", { cookie: "better-auth.session_token=forged.value" });
    expect(res.status).toBe(401);
  });

  it("keeps health checks public", async () => {
    expect((await call("/health/live")).res.status).toBe(200);
  });

  it("lets the portal origin call the API with credentials (CORS preflight)", async () => {
    const res = await fetch(`${base}/api/auth/sign-in/email`, {
      method: "OPTIONS",
      headers: {
        origin: PORTAL,
        "access-control-request-method": "POST",
        "access-control-request-headers": "content-type",
      },
    });
    expect(res.headers.get("access-control-allow-origin")).toBe(PORTAL);
    expect(res.headers.get("access-control-allow-credentials")).toBe("true");
  });

  it("never allows another origin (the browser blocks the mismatch)", async () => {
    const res = await fetch(`${base}/me`, { headers: { origin: "https://evil.example" } });
    // No allow-origin header at all for a stranger; the portal's own origin is still answered.
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    const portal = await fetch(`${base}/me`, { headers: { origin: PORTAL } });
    expect(portal.headers.get("access-control-allow-origin")).toBe(PORTAL);
  });
});

describe("organizations", () => {
  let cookie: string;
  let mei: string;

  beforeAll(async () => {
    ({ id: mei, cookie } = await createSignedInAccount(app, base, { email: "mei@northwind.example", name: "Mei Tan" }));
    await db.owner.query(
      "INSERT INTO organization_membership (organization_id, user_id, role) VALUES ($1, $2, 'partner_finance')",
      [orgA, mei],
    );
  });

  it("lists only the organizations the user belongs to", async () => {
    const { body } = await call("/me/organizations", { cookie });
    expect(body).toEqual({
      organizations: [{ id: orgA, name: "Northwind Systems", slug: "northwind-systems", role: "partner_finance" }],
    });
  });

  it("refuses to switch to an organization the user does not belong to", async () => {
    const { res, body } = await call("/me/active-organization", {
      method: "PUT",
      body: { organizationId: orgB },
      cookie,
    });
    expect(res.status).toBe(404);
    expect(body.error.code).toBe("not_found");
  });

  it("validates the request body", async () => {
    const { res, body } = await call("/me/active-organization", {
      method: "PUT",
      body: { organizationId: "nope" },
      cookie,
    });
    expect(res.status).toBe(400);
    expect(body.error.code).toBe("validation_failed");
  });

  it("switches to a member organization and shows it on /me", async () => {
    const put = await call("/me/active-organization", { method: "PUT", body: { organizationId: orgA }, cookie });
    expect(put.res.status).toBe(200);
    expect(put.body).toEqual({
      id: orgA,
      name: "Northwind Systems",
      slug: "northwind-systems",
      role: "partner_finance",
    });
    const me = await call("/me", { cookie });
    expect(me.body.activeOrganization).toEqual({
      id: orgA,
      name: "Northwind Systems",
      slug: "northwind-systems",
      role: "partner_finance",
    });
  });

  it("switches only the current session, not the user's other sessions", async () => {
    const second = await call("/api/auth/sign-in/email", {
      method: "POST",
      body: { email: "mei@northwind.example", password: PASSWORD },
    });
    const otherCookie = cookieFrom(second.res);
    await db.owner.query(
      "INSERT INTO organization_membership (organization_id, user_id, role) VALUES ($1, $2, 'partner_sales')",
      [orgB, mei],
    );
    try {
      await call("/me/active-organization", { method: "PUT", body: { organizationId: orgB }, cookie: otherCookie });
      expect((await call("/me", { cookie: otherCookie })).body.activeOrganization.id).toBe(orgB);
      expect((await call("/me", { cookie })).body.activeOrganization.id).toBe(orgA);
    } finally {
      await db.owner.query("DELETE FROM organization_membership WHERE organization_id = $1 AND user_id = $2", [
        orgB,
        mei,
      ]);
    }
  });

  it("builds a tenant context that shows only that organization's rows", async () => {
    const identity = app.get(IdentityService);
    const session = await db.auth.query<{ id: string }>(
      "SELECT id FROM auth_session WHERE user_id = $1 AND active_organization_id IS NOT NULL",
      [mei],
    );
    const ctx = await identity.tenantContext({
      userId: mei,
      sessionId: session.rows[0]!.id,
      activeOrganizationId: orgA,
      workspaceSlug: null,
    });
    expect(ctx).toEqual({ organizationId: orgA, userId: mei, actorKind: "partner_member" });
    const deals = await app.get(Database).withTenant(ctx, (tx) => tx.select().from(schema.dealRegistration));
    expect(deals.map((d) => d.customerName)).toEqual(["Customer of A"]);
  });

  it("reports a switch on a session that no longer exists instead of claiming success", async () => {
    const identity = app.get(IdentityService);
    await expect(
      identity.setActiveOrganization(
        {
          userId: mei,
          sessionId: "00000000-0000-4000-8000-000000000000",
          activeOrganizationId: null,
          workspaceSlug: null,
        },
        orgA,
      ),
    ).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("refuses a tenant context for an organization the user does not belong to", async () => {
    const identity = app.get(IdentityService);
    await expect(
      identity.tenantContext({ userId: mei, sessionId: "unused", activeOrganizationId: orgB, workspaceSlug: null }),
    ).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("drops the active organization as soon as the membership is removed", async () => {
    await db.owner.query("UPDATE organization_membership SET status = 'removed' WHERE user_id = $1", [mei]);
    try {
      const me = await call("/me", { cookie });
      expect(me.body.activeOrganization).toBeNull();
      expect((await call("/me/organizations", { cookie })).body).toEqual({ organizations: [] });
      const identity = app.get(IdentityService);
      await expect(
        identity.tenantContext({ userId: mei, sessionId: "unused", activeOrganizationId: orgA, workspaceSlug: null }),
      ).rejects.toMatchObject({
        code: "forbidden",
      });
    } finally {
      await db.owner.query("UPDATE organization_membership SET status = 'active' WHERE user_id = $1", [mei]);
    }
  });

  it("does not let one user see another user's organizations", async () => {
    const { cookie: other } = await createSignedInAccount(app, base, { email: "eve@quayside.example", name: "Eve" });
    const { body } = await call("/me/organizations", { cookie: other });
    expect(body).toEqual({ organizations: [] });
  });
});

describe("Better Auth's login check at startup", () => {
  it("accepts melp_auth", async () => {
    await expect(assertAuthLogin(app.get<pg.Pool>(AUTH_POOL))).resolves.toBeUndefined();
  });

  it("refuses the API's login, which can reach partner tables", async () => {
    const pool = new pg.Pool({ connectionString: db.urls.app, max: 1 });
    try {
      await expect(assertAuthLogin(pool)).rejects.toThrow(UnsafeDatabaseLoginError);
    } finally {
      await pool.end();
    }
  });

  it("refuses the schema owner", async () => {
    await expect(assertAuthLogin(db.owner)).rejects.toThrow(UnsafeDatabaseLoginError);
  });
});
