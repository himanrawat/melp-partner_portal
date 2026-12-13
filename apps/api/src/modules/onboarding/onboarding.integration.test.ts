import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { OnboardingResponseSchema, StaffApplicationResponseSchema, StaffSetupResponseSchema } from "@melp/contracts";
import { createTestDatabase, type TestDatabase } from "@melp/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../../app.module.js";
import { configureApp } from "../../platform/http/configure-app.js";
import {
  agreementAcceptance,
  applicationAnswers,
  cookieFrom,
  createSignedInAccount,
  TEST_PASSWORD,
  TEST_PORTAL,
} from "../../test-fixtures/accounts.js";

/**
 * The partner application end to end (ADR 0011): a self-registered admin
 * fills it in while Melp reviews the request; Melp's acceptance approves it;
 * nobody else writes it, and partner data stays locked until it is sent.
 * Once approved, the admin accepts the agreement and sends payout details
 * or puts them off (ADR 0013); Melp verifies or rejects sent details.
 */
const STAFF_TOKEN = "staff-token-for-onboarding-tests-0123456789";
const OPEN_TRACKS = "referral,reseller";

let db: TestDatabase;
let app: INestApplication;
let base: string;

type CallInit = { method?: string; body?: unknown; cookie?: string; staff?: boolean };

async function call(path: string, init: CallInit = {}) {
  const headers: Record<string, string> = { origin: TEST_PORTAL };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.cookie) headers.cookie = init.cookie;
  if (init.staff) headers.authorization = `Bearer ${STAFF_TOKEN}`;
  const res = await fetch(`${base}${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await res.text();
  return { res, body: text ? JSON.parse(text) : undefined };
}

async function signUp(email: string, company: string): Promise<string> {
  const { res } = await call("/sign-up", {
    method: "POST",
    body: { name: "Person", email, company, password: TEST_PASSWORD },
  });
  expect(res.status).toBe(200);
  return cookieFrom(res);
}

const organizationOf = async (domain: string) =>
  (await db.owner.query<{ id: string }>("SELECT id FROM organization WHERE email_domain = $1", [domain])).rows[0]!.id;
const userIdOf = async (email: string) =>
  (await db.auth.query<{ id: string }>("SELECT id FROM auth_user WHERE email = $1", [email])).rows[0]!.id;

beforeAll(async () => {
  db = await createTestDatabase();
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = db.urls.app;
  process.env.AUTH_DATABASE_URL = db.urls.auth;
  process.env.BETTER_AUTH_SECRET = "onboarding-integration-secret-at-least-32-chars";
  process.env.PORTAL_ORIGIN = TEST_PORTAL;
  process.env.MELP_STAFF_API_TOKEN = STAFF_TOKEN;
  process.env.ONBOARDING_TRACKS = OPEN_TRACKS;
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(0);
  base = (await app.getUrl()).replace("[::1]", "localhost");
});

afterAll(async () => {
  delete process.env.MELP_STAFF_API_TOKEN;
  delete process.env.ONBOARDING_TRACKS;
  await app?.close();
  await db?.drop();
});

describe("the partner application while Melp reviews the request", () => {
  let cookie: string;

  it("starts as a draft with what the person already told Melp, and the open tracks", async () => {
    cookie = await signUp("rae@lantern.example", "Lantern Labs");
    expect((await call("/me", { cookie })).body.user).toMatchObject({
      approvalStatus: "pending",
      onboardingRequired: true,
    });
    const { res, body } = await call("/onboarding", { cookie });
    expect(res.status).toBe(200);
    const onboarding = OnboardingResponseSchema.parse(body);
    expect(onboarding.tracks).toEqual(["referral", "reseller"]);
    expect(onboarding.application).toMatchObject({
      status: "draft",
      draft: { contact: { workEmail: "rae@lantern.example" }, company: { companyName: "Lantern Labs" } },
    });
    expect(onboarding.agreement.status).toBe("locked");
  });

  it("saves progress, and refuses fields the form does not have", async () => {
    const saved = await call("/onboarding/application", {
      method: "PUT",
      cookie,
      body: { contact: { firstName: "Rae", workEmail: "rae@lantern.example" } },
    });
    expect(saved.res.status).toBe(200);
    expect(saved.body.application.draft).toEqual({ contact: { firstName: "Rae", workEmail: "rae@lantern.example" } });
    const sneaky = await call("/onboarding/application", {
      method: "PUT",
      cookie,
      body: { contact: { isAdmin: "yes" } },
    });
    expect(sneaky.res.status).toBe(400);
  });

  it("refuses a track the program has not opened", async () => {
    const answers = applicationAnswers({ email: "rae@lantern.example", company: "Lantern Labs" });
    const closed = await call("/onboarding/application/submit", {
      method: "POST",
      cookie,
      body: { ...answers, partnership: { ...answers.partnership, track: "distributor" } },
    });
    expect(closed.res.status).toBe(400);
    expect(closed.body.error.details[0].path).toBe("partnership.track");
  });

  it("submits once: the request waits for Melp and partner data stays locked", async () => {
    const answers = applicationAnswers({ email: "rae@lantern.example", company: "Lantern Labs" });
    const submitted = await call("/onboarding/application/submit", { method: "POST", cookie, body: answers });
    expect(submitted.res.status).toBe(200);
    expect(submitted.body.application).toMatchObject({ status: "submitted", track: "referral" });
    expect((await call("/me", { cookie })).body.user.onboardingRequired).toBe(false);
    expect((await call("/onboarding/application/submit", { method: "POST", cookie, body: answers })).res.status).toBe(
      409,
    );
    expect((await call("/onboarding/application", { method: "PUT", cookie, body: {} })).res.status).toBe(409);
  });

  it("shows Melp the answers, and Melp's acceptance approves the application", async () => {
    const organizationId = await organizationOf("lantern.example");
    const requests = await call("/staff/partner-requests", { staff: true });
    expect(
      requests.body.requests.find((r: { organizationId: string }) => r.organizationId === organizationId),
    ).toMatchObject({ applicationStatus: "submitted" });
    const application = StaffApplicationResponseSchema.parse(
      (await call(`/staff/organizations/${organizationId}/application`, { staff: true })).body,
    );
    expect(application.answers?.company.companyName).toBe("Lantern Labs");
    const userId = await userIdOf("rae@lantern.example");
    expect(
      (
        await call(`/staff/partner-requests/${userId}/accept`, {
          method: "POST",
          staff: true,
          body: { allowMembers: false },
        })
      ).res.status,
    ).toBe(204);
    const approved = OnboardingResponseSchema.parse((await call("/onboarding", { cookie })).body);
    expect(approved.application).toMatchObject({
      status: "approved",
      track: "referral",
      answers: { company: { companyName: "Lantern Labs" } },
    });
    expect(approved.agreement).toEqual({ status: "ready", version: "1", documentUrl: null });
    expect(approved.payout).toEqual({ status: "locked" });
    // Approved, so the last onboarding steps come before partner data.
    expect((await call("/me", { cookie })).body.user.onboardingRequired).toBe(true);
    expect((await call("/team", { cookie })).res.status).toBe(403);
  });

  it("answers 404 to staff for an organization without an application, and 401 without the token", async () => {
    expect(
      (await call("/staff/organizations/00000000-0000-4000-8000-000000000000/application", { staff: true })).res.status,
    ).toBe(404);
    expect((await call(`/staff/organizations/${await organizationOf("lantern.example")}/application`)).res.status).toBe(
      401,
    );
  });
});

describe("who may fill in an application", () => {
  it("lets only the organization's admin write it", async () => {
    await signUp("ola@beacon.example", "Beacon Co");
    const organizationId = await organizationOf("beacon.example");
    // A sales member of that organization, active and approved, reads progress but cannot write.
    const sales = await createSignedInAccount(app, base, { email: "sam@elsewhere.example", name: "Sam" });
    await db.owner.query(
      "INSERT INTO organization_membership (organization_id, user_id, role) VALUES ($1, $2, 'partner_sales')",
      [organizationId, sales.id],
    );
    await db.owner.query(
      "UPDATE partner_application SET status = 'approved', answers = $2::jsonb, track = 'referral' WHERE organization_id = $1",
      [organizationId, JSON.stringify(applicationAnswers({ email: "ola@beacon.example", company: "Beacon Co" }))],
    );
    expect(
      (await call("/me/active-organization", { method: "PUT", cookie: sales.cookie, body: { organizationId } })).res
        .status,
    ).toBe(200);
    expect((await call("/onboarding", { cookie: sales.cookie })).res.status).toBe(200);
    expect((await call("/onboarding/application", { method: "PUT", cookie: sales.cookie, body: {} })).res.status).toBe(
      403,
    );
    // Sales members neither accept the agreement nor see or send payout details.
    expect((await call("/onboarding", { cookie: sales.cookie })).body.payout).toBeNull();
    expect(
      (
        await call("/onboarding/agreement", {
          method: "POST",
          cookie: sales.cookie,
          body: agreementAcceptance({ legalName: "Beacon" }),
        })
      ).res.status,
    ).toBe(403);
    expect((await call("/onboarding/payout/later", { method: "POST", cookie: sales.cookie })).res.status).toBe(403);
  });

  it("refuses someone with no organization at all", async () => {
    const loner = await createSignedInAccount(app, base, { email: "lou@nowhere.example", name: "Lou" });
    expect((await call("/onboarding", { cookie: loner.cookie })).res.status).toBe(403);
    expect(
      (
        await call("/onboarding/application/submit", {
          method: "POST",
          cookie: loner.cookie,
          body: applicationAnswers({ email: "lou@nowhere.example", company: "None" }),
        })
      ).res.status,
    ).toBe(403);
  });
});

describe("onboarding after Melp approved the application", () => {
  const PAYOUT = {
    taxId: "GB123456789",
    holder: "Lantern Labs Ltd",
    account: "gb29 nwbk 6016-1331 9268 19",
    bankCode: "nwbkgb2l",
  };
  let cookie: string;
  let organizationId: string;

  beforeAll(async () => {
    cookie = cookieFrom(
      (
        await call("/api/auth/sign-in/email", {
          method: "POST",
          body: { email: "rae@lantern.example", password: TEST_PASSWORD },
        })
      ).res,
    );
    organizationId = await organizationOf("lantern.example");
  });

  it("asks for the agreement before payout details", async () => {
    const early = await call("/onboarding/payout", { method: "PUT", cookie, body: PAYOUT });
    expect(early.res.status).toBe(409);
    expect((await call("/onboarding/payout/later", { method: "POST", cookie })).res.status).toBe(409);
  });

  it("accepts only the current version, once, with the box ticked", async () => {
    const acceptance = agreementAcceptance({ legalName: "Lantern Labs Ltd" });
    expect(
      (await call("/onboarding/agreement", { method: "POST", cookie, body: { ...acceptance, accepted: false } })).res
        .status,
    ).toBe(400);
    expect(
      (await call("/onboarding/agreement", { method: "POST", cookie, body: { ...acceptance, version: "0" } })).res
        .status,
    ).toBe(409);
    const accepted = await call("/onboarding/agreement", { method: "POST", cookie, body: acceptance });
    expect(accepted.res.status).toBe(200);
    const onboarding = OnboardingResponseSchema.parse(accepted.body);
    expect(onboarding.agreement).toMatchObject({ status: "accepted", legalName: "Lantern Labs Ltd", version: "1" });
    expect(onboarding.payout).toEqual({ status: "not_started" });
    expect((await call("/onboarding/agreement", { method: "POST", cookie, body: acceptance })).res.status).toBe(409);
    expect((await call("/me", { cookie })).body.user.onboardingRequired).toBe(true);
  });

  it("opens the workspace when the admin adds payout details later", async () => {
    const later = await call("/onboarding/payout/later", { method: "POST", cookie });
    expect(later.res.status).toBe(200);
    expect(later.body.payout).toEqual({ status: "deferred" });
    expect((await call("/onboarding/payout/later", { method: "POST", cookie })).res.status).toBe(409);
    expect((await call("/me", { cookie })).body.user.onboardingRequired).toBe(false);
    expect(
      (await call("/me/active-organization", { method: "PUT", cookie, body: { organizationId } })).res.status,
    ).toBe(200);
    expect((await call("/team", { cookie })).res.status).toBe(200);
  });

  it("takes the details later and shows the partner only their last characters", async () => {
    const sent = await call("/onboarding/payout", { method: "PUT", cookie, body: PAYOUT });
    expect(sent.res.status).toBe(200);
    expect(OnboardingResponseSchema.parse(sent.body).payout).toMatchObject({
      status: "in_review",
      holder: "Lantern Labs Ltd",
      account: "•••• 6819",
      taxId: "•••• 6789",
      bankCode: "NWBKGB2L",
    });
    const setup = StaffSetupResponseSchema.parse(
      (await call(`/staff/organizations/${organizationId}/setup`, { staff: true })).body,
    );
    expect(setup.agreement).toMatchObject({ legalName: "Lantern Labs Ltd", signerName: "Test Partner" });
    expect(setup.payout).toMatchObject({
      status: "in_review",
      account: "GB29NWBK60161331926819",
      taxId: "GB123456789",
    });
  });

  it("lets Melp reject with a reason the partner sees, then verify corrected details", async () => {
    expect(
      (
        await call(`/staff/organizations/${organizationId}/payout/reject`, {
          method: "POST",
          staff: true,
          body: { reason: " " },
        })
      ).res.status,
    ).toBe(400);
    expect(
      (
        await call(`/staff/organizations/${organizationId}/payout/reject`, {
          method: "POST",
          staff: true,
          body: { reason: "The bank code does not match the account." },
        })
      ).res.status,
    ).toBe(204);
    expect((await call("/onboarding", { cookie })).body.payout).toMatchObject({
      status: "rejected",
      reason: "The bank code does not match the account.",
    });
    expect(
      (await call("/onboarding/payout", { method: "PUT", cookie, body: { ...PAYOUT, bankCode: "NWBKGB21" } })).body
        .payout.status,
    ).toBe("in_review");
    expect(
      (await call(`/staff/organizations/${organizationId}/payout/verify`, { method: "POST", staff: true })).res.status,
    ).toBe(204);
    expect((await call("/onboarding", { cookie })).body.payout).toMatchObject({
      status: "verified",
      bankCode: "NWBKGB21",
    });
    const listed = (await call("/staff/organizations", { staff: true })).body.organizations.find(
      (o: { id: string }) => o.id === organizationId,
    );
    expect(listed).toMatchObject({ agreementAccepted: true, payoutStatus: "verified" });
    const audited = await call("/audit-events", { cookie });
    expect(audited.res.status).toBe(200);
    expect(audited.body.events.map((event: { action: string }) => event.action)).toEqual(
      expect.arrayContaining([
        "application.submitted",
        "request.accepted",
        "agreement.accepted",
        "payout.deferred",
        "payout.submitted",
        "payout.rejected",
        "payout.verified",
      ]),
    );
    expect(audited.body.events.find((event: { action: string }) => event.action === "payout.verified")).toMatchObject({
      actorKind: "staff_token",
      actorUserId: null,
    });
    expect(JSON.stringify(audited.body)).not.toContain(PAYOUT.taxId);
  });

  it("answers 404 to staff without an organization or details to decide on", async () => {
    const unknown = "00000000-0000-4000-8000-000000000000";
    expect((await call(`/staff/organizations/${unknown}/setup`, { staff: true })).res.status).toBe(404);
    expect(
      (await call(`/staff/organizations/${unknown}/payout/verify`, { method: "POST", staff: true })).res.status,
    ).toBe(404);
    expect((await call(`/staff/organizations/${organizationId}/setup`)).res.status).toBe(401);
  });
});
