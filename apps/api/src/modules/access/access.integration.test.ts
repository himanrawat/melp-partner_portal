import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { CreatePartnerResponseSchema, PartnerRequestsResponseSchema } from "@melp/contracts";
import { createTestDatabase, type TestDatabase } from "@melp/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../../app.module.js";
import { configureApp } from "../../platform/http/configure-app.js";
import {
  applicationAnswers,
  cookieFrom,
  finishPartnerSetup,
  TEST_PASSWORD,
  TEST_PORTAL,
} from "../../test-fixtures/accounts.js";

/**
 * Partner access end to end (ADR 0010, docs/PARTNER_ACCESS_PLAN.md): self
 * sign-up with the company-domain rule, Melp staff accepting, declining and
 * creating partners, closed accounts and temporary passwords.
 */
const STAFF_TOKEN = "staff-token-for-integration-tests-0123456789";

let db: TestDatabase;
let app: INestApplication;
let base: string;

type CallInit = { method?: string; body?: unknown; cookie?: string; staff?: string };

async function call(path: string, init: CallInit = {}) {
  const headers: Record<string, string> = { origin: TEST_PORTAL };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.cookie) headers.cookie = init.cookie;
  if (init.staff) headers.authorization = `Bearer ${init.staff}`;
  const res = await fetch(`${base}${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await res.text();
  return { res, body: text ? JSON.parse(text) : undefined };
}

const staff = (path: string, init: Omit<CallInit, "staff"> = {}) => call(path, { ...init, staff: STAFF_TOKEN });

async function signUp(email: string, company: string) {
  return call("/sign-up", { method: "POST", body: { name: "Person", email, company, password: TEST_PASSWORD } });
}

async function signIn(email: string, password = TEST_PASSWORD) {
  return call("/api/auth/sign-in/email", { method: "POST", body: { email, password } });
}

async function userIdOf(email: string): Promise<string> {
  return (await db.auth.query<{ id: string }>("SELECT id FROM auth_user WHERE email = $1", [email])).rows[0]!.id;
}

async function selectFirstOrganization(cookie: string): Promise<string> {
  const orgs = await call("/me/organizations", { cookie });
  const id: string = orgs.body.organizations[0].id;
  expect(
    (await call("/me/active-organization", { method: "PUT", body: { organizationId: id }, cookie })).res.status,
  ).toBe(200);
  return id;
}

beforeAll(async () => {
  db = await createTestDatabase();
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = db.urls.app;
  process.env.AUTH_DATABASE_URL = db.urls.auth;
  process.env.BETTER_AUTH_SECRET = "access-integration-secret-at-least-32-chars";
  process.env.PORTAL_ORIGIN = TEST_PORTAL;
  process.env.MELP_STAFF_API_TOKEN = STAFF_TOKEN;
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(0);
  base = (await app.getUrl()).replace("[::1]", "localhost");
});

afterAll(async () => {
  delete process.env.MELP_STAFF_API_TOKEN;
  await app?.close();
  await db?.drop();
});

describe("self sign-up (POST /sign-up)", () => {
  it("creates a pending account with its own pending organization and signs the person in", async () => {
    const { res } = await signUp("mira@quayside.example", "Quayside Studios");
    expect(res.status).toBe(200);
    const cookie = cookieFrom(res);
    const me = await call("/me", { cookie });
    expect(me.body.user).toMatchObject({
      email: "mira@quayside.example",
      approvalStatus: "pending",
      mustChangePassword: false,
    });
    const org = await db.owner.query(
      "SELECT name, email_domain, allow_members FROM organization WHERE email_domain = 'quayside.example'",
    );
    expect(org.rows).toEqual([{ name: "Quayside Studios", email_domain: "quayside.example", allow_members: false }]);
    // The membership is pending, so no organization is open to the person yet.
    expect((await call("/me/organizations", { cookie })).body).toEqual({ organizations: [] });
  });

  it("refuses a second sign-up from the same company domain and keeps no account for it", async () => {
    const { res, body } = await signUp("tom@Quayside.example", "Quayside again");
    expect(res.status).toBe(409);
    expect(body.error.code).toBe("company_has_account");
    expect((await db.auth.query("SELECT 1 FROM auth_user WHERE email = 'tom@quayside.example'")).rowCount).toBe(0);
  });

  it("refuses an email that already has an account", async () => {
    const { res, body } = await signUp("mira@quayside.example", "Quayside Studios");
    expect(res.status).toBe(409);
    expect(body.error.code).toBe("conflict");
  });

  it("never groups public email domains", async () => {
    expect((await signUp("first.person@gmail.com", "First Co")).res.status).toBe(200);
    expect((await signUp("second.person@gmail.com", "Second Co")).res.status).toBe(200);
    const orgs = await db.owner.query("SELECT email_domain FROM organization WHERE name IN ('First Co', 'Second Co')");
    expect(orgs.rows).toEqual([{ email_domain: null }, { email_domain: null }]);
  });

  it("validates the request", async () => {
    const { res, body } = await call("/sign-up", {
      method: "POST",
      body: { email: "not-an-email", name: "", company: "", password: "short" },
    });
    expect(res.status).toBe(400);
    expect(body.error.code).toBe("validation_failed");
  });

  it("switches Better Auth's own sign-up route off", async () => {
    const { res } = await call("/api/auth/sign-up/email", {
      method: "POST",
      body: { email: "x@bypass.example", password: TEST_PASSWORD, name: "X" },
    });
    expect(res.status).toBe(400);
    expect((await db.auth.query("SELECT 1 FROM auth_user WHERE email = 'x@bypass.example'")).rowCount).toBe(0);
  });
});

describe("the Melp staff API", () => {
  it("refuses requests without the staff token, or with a partner session", async () => {
    expect((await call("/staff/partner-requests")).res.status).toBe(401);
    expect((await call("/staff/partner-requests", { staff: "wrong-token-wrong-token-wrong-token" })).res.status).toBe(
      401,
    );
    const session = cookieFrom((await signIn("mira@quayside.example")).res);
    expect((await call("/staff/partner-requests", { cookie: session })).res.status).toBe(401);
  });

  it("lists pending partner requests with their organization", async () => {
    const { res, body } = await staff("/staff/partner-requests");
    expect(res.status).toBe(200);
    const requests = PartnerRequestsResponseSchema.parse(body).requests;
    expect(requests.find((r) => r.email === "mira@quayside.example")).toMatchObject({
      organizationName: "Quayside Studios",
      emailDomain: "quayside.example",
    });
  });

  it("accepts a request: the person is approved and their organization opens, with Melp's member setting", async () => {
    const userId = await userIdOf("mira@quayside.example");
    const accepted = await staff(`/staff/partner-requests/${userId}/accept`, {
      method: "POST",
      body: { allowMembers: true, role: "partner_admin" },
    });
    expect(accepted.res.status).toBe(204);
    const cookie = cookieFrom((await signIn("mira@quayside.example")).res);
    expect((await call("/me", { cookie })).body.user.approvalStatus).toBe("approved");
    await selectFirstOrganization(cookie);
    // Accepted, but the admin has not sent the partner application yet (ADR 0011).
    expect((await call("/team", { cookie })).res.status).toBe(403);
    const submitted = await call("/onboarding/application/submit", {
      method: "POST",
      cookie,
      body: applicationAnswers({ email: "mira@quayside.example", company: "Quayside" }),
    });
    expect(submitted.body.application.status).toBe("approved");
    // Approved: the agreement and the payout answer still come first (ADR 0013).
    expect((await call("/me", { cookie })).body.user.onboardingRequired).toBe(true);
    expect((await call("/team", { cookie })).res.status).toBe(403);
    await finishPartnerSetup(base, { cookie, legalName: "Quayside Studios Ltd" });
    expect((await call("/team", { cookie })).res.status).toBe(200);
    const org = await db.owner.query("SELECT allow_members FROM organization WHERE email_domain = 'quayside.example'");
    expect(org.rows[0]).toEqual({ allow_members: true });
    // Accepting again is not possible: the request is no longer pending.
    expect(
      (await staff(`/staff/partner-requests/${userId}/accept`, { method: "POST", body: { allowMembers: false } })).res
        .status,
    ).toBe(404);
    const audit = await db.owner.query(
      "SELECT actor_kind, actor_user_id FROM audit_event WHERE organization_id = (SELECT id FROM organization WHERE email_domain = 'quayside.example') AND action = 'request.accepted'",
    );
    expect(audit.rows).toEqual([{ actor_kind: "staff_token", actor_user_id: null }]);
  });

  it("declines a request: signed out, refused at sign-in, and the company domain released", async () => {
    const { res } = await signUp("lee@declined.example", "Declined Ltd");
    const cookie = cookieFrom(res);
    const userId = await userIdOf("lee@declined.example");
    expect((await staff(`/staff/partner-requests/${userId}/decline`, { method: "POST" })).res.status).toBe(204);
    expect((await call("/me", { cookie })).res.status).toBe(401);
    const again = await signIn("lee@declined.example");
    expect(again.res.status).toBe(403);
    expect(again.body.code).toBe("ACCOUNT_CLOSED");
    expect((await signUp("kim@declined.example", "Declined Ltd, second try")).res.status).toBe(200);
    const audit = await db.owner.query(
      "SELECT actor_kind, actor_user_id FROM audit_event WHERE target_id = $1 AND action = 'request.declined'",
      [userId],
    );
    expect(audit.rows).toEqual([{ actor_kind: "staff_token", actor_user_id: null }]);
  });

  it("answers 404 for someone without a pending request", async () => {
    expect(
      (await staff("/staff/partner-requests/00000000-0000-4000-8000-000000000000/decline", { method: "POST" })).res
        .status,
    ).toBe(404);
  });
});

describe("partners Melp creates (temporary password)", () => {
  let temporaryPassword: string;

  it("creates an approved partner and returns the temporary password once", async () => {
    const { res, body } = await staff("/staff/partners", {
      method: "POST",
      body: { name: "Ana Ruiz", email: "ana@harbor.example", company: "Harbor Labs", allowMembers: false },
    });
    expect(res.status).toBe(200);
    temporaryPassword = CreatePartnerResponseSchema.parse(body).temporaryPassword;
    expect(temporaryPassword.length).toBeGreaterThanOrEqual(20);
    const audit = await db.owner.query(
      "SELECT actor_kind, actor_user_id FROM audit_event WHERE organization_id = $1 AND action = 'partner.created'",
      [body.organizationId],
    );
    expect(audit.rows).toEqual([{ actor_kind: "staff_token", actor_user_id: null }]);
  });

  it("refuses a company domain that already has an organization", async () => {
    const { res, body } = await staff("/staff/partners", {
      method: "POST",
      body: { name: "Bo", email: "bo@harbor.example", company: "Harbor Labs", allowMembers: false },
    });
    expect(res.status).toBe(409);
    expect(body.error.code).toBe("company_has_account");
  });

  it("asks for a new password before any partner data, then opens the workspace", async () => {
    const cookie = cookieFrom((await signIn("ana@harbor.example", temporaryPassword)).res);
    expect((await call("/me", { cookie })).body.user).toMatchObject({
      approvalStatus: "approved",
      mustChangePassword: true,
    });
    await selectFirstOrganization(cookie);
    const blocked = await call("/team", { cookie });
    expect(blocked.res.status).toBe(403);

    const wrong = await call("/me/password", {
      method: "POST",
      cookie,
      body: { currentPassword: "not it", newPassword: "a new strong password" },
    });
    expect(wrong.res.status).toBe(400);
    expect(wrong.body.error.details[0].path).toBe("currentPassword");

    const changed = await call("/me/password", {
      method: "POST",
      cookie,
      body: { currentPassword: temporaryPassword, newPassword: "a new strong password" },
    });
    expect(changed.res.status).toBe(204);
    expect((await call("/me", { cookie })).body.user).toMatchObject({
      mustChangePassword: false,
      onboardingRequired: true,
    });
    expect((await call("/team", { cookie })).res.status).toBe(403);
    const submitted = await call("/onboarding/application/submit", {
      method: "POST",
      cookie,
      body: applicationAnswers({ email: "ana@harbor.example", company: "Harbor Labs" }),
    });
    expect(submitted.res.status).toBe(200);
    await finishPartnerSetup(base, { cookie, legalName: "Harbor Labs Ltd" });
    expect((await call("/team", { cookie })).res.status).toBe(200);
    expect((await signIn("ana@harbor.example", "a new strong password")).res.status).toBe(200);
  });
});

describe("the API's own access lock", () => {
  it("refuses partner data to an account Melp has not approved", async () => {
    const { res } = await signUp("wait@pending.example", "Pending Co");
    const cookie = cookieFrom(res);
    const orgId = (
      await db.owner.query<{ id: string }>("SELECT id FROM organization WHERE email_domain = 'pending.example'")
    ).rows[0]!.id;
    // Even with an active membership added behind the API's back, an unapproved account gets no partner data.
    await db.owner.query("UPDATE organization_membership SET status = 'active' WHERE organization_id = $1", [orgId]);
    expect(
      (await call("/me/active-organization", { method: "PUT", body: { organizationId: orgId }, cookie })).res.status,
    ).toBe(200);
    expect((await call("/team", { cookie })).res.status).toBe(403);
  });
});
