import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  AddMemberResponseSchema,
  CreatePartnerResponseSchema,
  PartnerRequestsResponseSchema,
  StaffMembersResponseSchema,
  StaffOrganizationsResponseSchema,
  TeamResponseSchema,
} from "@melp/contracts";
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
 * Members, join requests and subdomains end to end (ADR 0012): a same-domain
 * sign-up asks to join; the organization's admin, or Melp, accepts or
 * declines; the admin adds basic users with temporary passwords; Melp
 * changes whether members are allowed, roles and the subdomain.
 */
const STAFF_TOKEN = "staff-token-for-members-tests-0123456789ab";
const NEW_PASSWORD = "a brand new password";

let db: TestDatabase;
let app: INestApplication;
let base: string;
let organizationId: string;
let adminCookie: string;
/** Sam's temporary password, to prove the audit trail never holds it. */
let samTemporaryPassword: string;

type CallInit = {
  method?: string;
  body?: unknown;
  cookie?: string;
  staff?: boolean;
  origin?: string | null;
  workspace?: string;
};

/** Organization subdomains for these tests: http://<slug>.melp.test:3000 (ADR 0012). */
const BASE_DOMAIN = "melp.test";
const subdomain = (slug: string) => `http://${slug}.${BASE_DOMAIN}:3000`;

async function call(path: string, init: CallInit = {}) {
  const headers: Record<string, string> = {};
  const origin = init.origin === undefined ? TEST_PORTAL : init.origin;
  if (origin !== null) headers.origin = origin;
  if (init.workspace) headers["x-melp-workspace"] = init.workspace;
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

const signUp = (email: string) =>
  call("/sign-up", {
    method: "POST",
    body: { name: email.split("@")[0], email, company: "Ignored for a join", password: TEST_PASSWORD },
  });
const signIn = (email: string, password = TEST_PASSWORD) =>
  call("/api/auth/sign-in/email", { method: "POST", body: { email, password } });
const userIdOf = async (email: string) =>
  (await db.auth.query<{ id: string }>("SELECT id FROM auth_user WHERE email = $1", [email])).rows[0]!.id;
const team = async (cookie = adminCookie) => TeamResponseSchema.parse((await call("/team", { cookie })).body);

/** Signs in with a temporary password, replaces it and opens the organization. */
async function firstSignIn(email: string, temporaryPassword: string): Promise<string> {
  const cookie = cookieFrom((await signIn(email, temporaryPassword)).res);
  expect(
    (
      await call("/me/password", {
        method: "POST",
        body: { currentPassword: temporaryPassword, newPassword: NEW_PASSWORD },
        cookie,
      })
    ).res.status,
  ).toBe(204);
  expect((await call("/me/active-organization", { method: "PUT", body: { organizationId }, cookie })).res.status).toBe(
    200,
  );
  return cookie;
}

beforeAll(async () => {
  db = await createTestDatabase();
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = db.urls.app;
  process.env.AUTH_DATABASE_URL = db.urls.auth;
  process.env.BETTER_AUTH_SECRET = "members-integration-secret-at-least-32-chars";
  process.env.PORTAL_ORIGIN = TEST_PORTAL;
  process.env.MELP_STAFF_API_TOKEN = STAFF_TOKEN;
  process.env.PORTAL_BASE_DOMAIN = BASE_DOMAIN;
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(0);
  base = (await app.getUrl()).replace("[::1]", "localhost");

  // Melp creates the partner with members allowed; its admin finishes the first sign-in and the application.
  const created = await call("/staff/partners", {
    method: "POST",
    staff: true,
    body: { name: "Ada Admin", email: "ada@northwind.example", company: "Northwind Systems", allowMembers: true },
  });
  const partner = CreatePartnerResponseSchema.parse(created.body);
  organizationId = partner.organizationId;
  const cookie = cookieFrom((await signIn("ada@northwind.example", partner.temporaryPassword)).res);
  expect(
    (
      await call("/me/password", {
        method: "POST",
        body: { currentPassword: partner.temporaryPassword, newPassword: NEW_PASSWORD },
        cookie,
      })
    ).res.status,
  ).toBe(204);
  const answers = applicationAnswers({ email: "ada@northwind.example", company: "Northwind Systems" });
  expect((await call("/onboarding/application/submit", { method: "POST", body: answers, cookie })).res.status).toBe(
    200,
  );
  await finishPartnerSetup(base, { cookie, legalName: "Northwind Systems Ltd" });
  expect((await call("/me/active-organization", { method: "PUT", body: { organizationId }, cookie })).res.status).toBe(
    200,
  );
  adminCookie = cookie;
});

afterAll(async () => {
  delete process.env.MELP_STAFF_API_TOKEN;
  delete process.env.PORTAL_BASE_DOMAIN;
  await app?.close();
  await db?.drop();
});

describe("join requests", () => {
  it("turns a same-domain sign-up into a join request the person and Melp can see", async () => {
    const { res } = await signUp("joe@northwind.example");
    expect(res.status).toBe(200);
    const me = await call("/me", { cookie: cookieFrom(res) });
    expect(me.body).toMatchObject({
      user: { approvalStatus: "pending", onboardingRequired: false },
      joinRequest: { organizationName: "Northwind Systems" },
    });
    const requests = PartnerRequestsResponseSchema.parse(
      (await call("/staff/partner-requests", { staff: true })).body,
    ).requests;
    expect(requests.find((r) => r.email === "joe@northwind.example")).toMatchObject({ kind: "join", organizationId });
  });

  it("lists it for the admin only", async () => {
    expect((await team()).joinRequests.map((r) => r.email)).toEqual(["joe@northwind.example"]);
  });

  it("lets the admin accept with a basic role, never as admin", async () => {
    const [request] = (await team()).joinRequests;
    const asAdmin = await call(`/team/join-requests/${request!.id}/accept`, {
      method: "POST",
      body: { role: "partner_admin" },
      cookie: adminCookie,
    });
    expect(asAdmin.res.status).toBe(400);
    const accepted = await call(`/team/join-requests/${request!.id}/accept`, {
      method: "POST",
      body: { role: "partner_finance" },
      cookie: adminCookie,
    });
    expect(accepted.res.status).toBe(200);
    const after = TeamResponseSchema.parse(accepted.body);
    expect(after.joinRequests).toEqual([]);
    expect(after.members.find((m) => m.email === "joe@northwind.example")?.role).toBe("partner_finance");
    // The person is approved and opens the workspace with their own password.
    const cookie = cookieFrom((await signIn("joe@northwind.example")).res);
    expect(
      (await call("/me/active-organization", { method: "PUT", body: { organizationId }, cookie })).res.status,
    ).toBe(200);
    expect((await call("/me", { cookie })).body.joinRequest).toBeNull();
  });

  it("keeps a basic member out of managing the team", async () => {
    const cookie = cookieFrom((await signIn("joe@northwind.example")).res);
    await call("/me/active-organization", { method: "PUT", body: { organizationId }, cookie });
    const added = await call("/team/members", {
      method: "POST",
      body: { name: "X", email: "x@northwind.example", role: "partner_sales" },
      cookie,
    });
    expect(added.res.status).toBe(403);
  });

  it("lets the admin decline, which closes that account", async () => {
    expect((await signUp("eve@northwind.example")).res.status).toBe(200);
    const [request] = (await team()).joinRequests;
    expect(
      (await call(`/team/join-requests/${request!.id}/decline`, { method: "POST", cookie: adminCookie })).res.status,
    ).toBe(200);
    expect((await signIn("eve@northwind.example")).res.status).toBe(403);
    expect((await team()).joinRequests).toEqual([]);
  });

  it("lets Melp accept a join request without changing the organization", async () => {
    expect((await signUp("max@northwind.example")).res.status).toBe(200);
    const userId = await userIdOf("max@northwind.example");
    expect(
      (await call(`/staff/partner-requests/${userId}/accept`, { method: "POST", body: {}, staff: true })).res.status,
    ).toBe(204);
    expect((await team()).members.find((m) => m.email === "max@northwind.example")?.role).toBe("partner_sales");
    const org = await db.owner.query("SELECT allow_members, email_domain FROM organization WHERE id = $1", [
      organizationId,
    ]);
    expect(org.rows).toEqual([{ allow_members: true, email_domain: "northwind.example" }]);
  });

  it("still asks Melp whether a new partner may have members", async () => {
    expect((await signUp("nia@quayside.example")).res.status).toBe(200);
    const userId = await userIdOf("nia@quayside.example");
    const { res, body } = await call(`/staff/partner-requests/${userId}/accept`, {
      method: "POST",
      body: {},
      staff: true,
    });
    expect(res.status).toBe(400);
    expect(body.error.details).toEqual([expect.objectContaining({ path: "allowMembers" })]);
  });
});

describe("basic users", () => {
  it("adds a member from the company domain with a temporary password", async () => {
    const wrong = await call("/team/members", {
      method: "POST",
      body: { name: "Out", email: "out@elsewhere.example", role: "partner_sales" },
      cookie: adminCookie,
    });
    expect(wrong.res.status).toBe(409);
    expect(wrong.body.error.details).toEqual([expect.objectContaining({ path: "email" })]);

    const added = await call("/team/members", {
      method: "POST",
      body: { name: "Sam Sales", email: "sam@northwind.example", role: "partner_sales" },
      cookie: adminCookie,
    });
    expect(added.res.status).toBe(200);
    const { team: after, temporaryPassword } = AddMemberResponseSchema.parse(added.body);
    samTemporaryPassword = temporaryPassword;
    expect(after.members.find((m) => m.email === "sam@northwind.example")?.role).toBe("partner_sales");
    const signedIn = await signIn("sam@northwind.example", temporaryPassword);
    expect((await call("/me", { cookie: cookieFrom(signedIn.res) })).body.user).toMatchObject({
      approvalStatus: "approved",
      mustChangePassword: true,
    });
    await firstSignIn("sam@northwind.example", temporaryPassword);
  });

  it("refuses an email that already has an account", async () => {
    const again = await call("/team/members", {
      method: "POST",
      body: { name: "Sam", email: "sam@northwind.example", role: "partner_sales" },
      cookie: adminCookie,
    });
    expect(again.res.status).toBe(409);
  });

  it("changes a basic member's role, never an admin's", async () => {
    const members = (await team()).members;
    const sam = members.find((m) => m.email === "sam@northwind.example")!;
    const ada = members.find((m) => m.email === "ada@northwind.example")!;
    const changed = await call(`/team/members/${sam.id}`, {
      method: "PATCH",
      body: { role: "partner_marketing" },
      cookie: adminCookie,
    });
    expect(TeamResponseSchema.parse(changed.body).members.find((m) => m.id === sam.id)?.role).toBe("partner_marketing");
    expect(
      (await call(`/team/members/${ada.id}`, { method: "PATCH", body: { role: "partner_sales" }, cookie: adminCookie }))
        .res.status,
    ).toBe(404);
  });

  it("stops adding members once Melp no longer allows them", async () => {
    const updated = await call(`/staff/organizations/${organizationId}`, {
      method: "PATCH",
      body: { allowMembers: false },
      staff: true,
    });
    expect(updated.body).toMatchObject({ allowMembers: false, slug: "northwind-systems" });
    const added = await call("/team/members", {
      method: "POST",
      body: { name: "Late", email: "late@northwind.example", role: "partner_sales" },
      cookie: adminCookie,
    });
    expect(added.res.status).toBe(409);
    expect((await signUp("late@northwind.example")).body.error.code).toBe("company_has_account");
    expect((await db.auth.query("SELECT 1 FROM auth_user WHERE email = 'late@northwind.example'")).rowCount).toBe(0);
    await call(`/staff/organizations/${organizationId}`, {
      method: "PATCH",
      body: { allowMembers: true },
      staff: true,
    });
  });
});

describe("the admin's limits", () => {
  it("never lets a partner admin grant or remove a Melp role or a partner admin", async () => {
    const members = (await team()).members;
    const sam = members.find((m) => m.email === "sam@northwind.example")!;
    const ada = members.find((m) => m.email === "ada@northwind.example")!;
    for (const role of ["partner_admin", "melp_program_admin"]) {
      const added = await call("/team/members", {
        method: "POST",
        body: { name: "Kim", email: "kim@northwind.example", role },
        cookie: adminCookie,
      });
      expect(added.res.status).toBe(400);
      const changed = await call(`/team/members/${sam.id}`, { method: "PATCH", body: { role }, cookie: adminCookie });
      expect(changed.res.status).toBe(400);
    }
    const demoted = await call(`/team/members/${ada.id}`, {
      method: "PATCH",
      body: { role: "partner_sales" },
      cookie: adminCookie,
    });
    expect(demoted.res.status).toBe(404);
    const after = (await team()).members;
    expect(after.filter((m) => m.role === "partner_admin").map((m) => m.email)).toEqual(["ada@northwind.example"]);
    expect(after.find((m) => m.id === sam.id)?.role).toBe(sam.role);
    expect((await db.auth.query("SELECT 1 FROM auth_user WHERE email = 'kim@northwind.example'")).rowCount).toBe(0);
  });
});

describe("audit of team changes", () => {
  it("records each admin change once, with the role and status before and after", async () => {
    const adaId = await userIdOf("ada@northwind.example");
    const membershipOf = async (email: string) =>
      (
        await db.owner.query<{ id: string }>(
          "SELECT id FROM organization_membership WHERE organization_id = $1 AND user_id = $2",
          [organizationId, await userIdOf(email)],
        )
      ).rows[0]!.id;
    const events = async () =>
      (
        await db.owner.query(
          `SELECT * FROM audit_event WHERE organization_id = $1 AND actor_kind = 'partner' AND target_type = 'membership'
           ORDER BY occurred_at, id`,
          [organizationId],
        )
      ).rows;
    const fact = (
      action: string,
      email: string,
      change: Partial<Record<"role_before" | "role_after" | "status_before" | "status_after", string>>,
    ) =>
      membershipOf(email).then((targetId) => ({
        action,
        target_id: targetId,
        actor_user_id: adaId,
        role_before: null,
        role_after: null,
        status_before: null,
        status_after: null,
        ...change,
      }));
    const expected = await Promise.all([
      fact("join_request.accepted", "joe@northwind.example", {
        role_before: "partner_sales",
        role_after: "partner_finance",
        status_before: "pending",
        status_after: "active",
      }),
      fact("join_request.declined", "eve@northwind.example", { status_before: "pending", status_after: "removed" }),
      fact("member.added", "sam@northwind.example", { role_after: "partner_sales", status_after: "active" }),
      fact("member.role_changed", "sam@northwind.example", {
        role_before: "partner_sales",
        role_after: "partner_marketing",
      }),
    ]);
    const rows = await events();
    // Refused attempts (400, 403, 404, 409) wrote nothing: exactly these four changes are recorded.
    expect(
      rows.map(({ action, target_id, actor_user_id, role_before, role_after, status_before, status_after }) => ({
        action,
        target_id,
        actor_user_id,
        role_before,
        role_after,
        status_before,
        status_after,
      })),
    ).toEqual(expected);
    expect(JSON.stringify(rows)).not.toContain(samTemporaryPassword);

    // Saving the role a member already has changes nothing and is not audited.
    const sam = (await team()).members.find((m) => m.email === "sam@northwind.example")!;
    const same = await call(`/team/members/${sam.id}`, {
      method: "PATCH",
      body: { role: sam.role },
      cookie: adminCookie,
    });
    expect(same.res.status).toBe(200);
    expect(await events()).toHaveLength(rows.length);
  });

  it("shows the admin the change in GET /audit-events", async () => {
    const { res, body } = await call("/audit-events", { cookie: adminCookie });
    expect(res.status).toBe(200);
    expect(body.events).toContainEqual(
      expect.objectContaining({
        action: "member.role_changed",
        roleBefore: "partner_sales",
        roleAfter: "partner_marketing",
        statusBefore: null,
        statusAfter: null,
      }),
    );
  });
});

describe("Melp staff", () => {
  it("changes any member's role, admin included", async () => {
    const joe = await userIdOf("joe@northwind.example");
    expect(
      (
        await call(`/staff/organizations/${organizationId}/members/${joe}`, {
          method: "PATCH",
          body: { role: "partner_admin" },
          staff: true,
        })
      ).res.status,
    ).toBe(204);
    expect((await team()).members.find((m) => m.email === "joe@northwind.example")?.role).toBe("partner_admin");
  });

  it("changes the subdomain, refusing one another organization has", async () => {
    const other = (
      await db.owner.query<{ slug: string }>("INSERT INTO organization (name) VALUES ('Quayside Labs') RETURNING slug")
    ).rows[0]!.slug;
    const taken = await call(`/staff/organizations/${organizationId}`, {
      method: "PATCH",
      body: { slug: other },
      staff: true,
    });
    expect(taken.res.status).toBe(409);
    expect(
      (
        await call(`/staff/organizations/${organizationId}`, {
          method: "PATCH",
          body: { slug: "Bad Label" },
          staff: true,
        })
      ).res.status,
    ).toBe(400);
    const renamed = await call(`/staff/organizations/${organizationId}`, {
      method: "PATCH",
      body: { slug: "northwind" },
      staff: true,
    });
    expect(renamed.body.slug).toBe("northwind");
    expect((await call("/me/organizations", { cookie: adminCookie })).body.organizations).toEqual([
      expect.objectContaining({ id: organizationId, slug: "northwind" }),
    ]);
  });

  it("lists every organization with its member counts and application status", async () => {
    const { res, body } = await call("/staff/organizations", { staff: true });
    expect(res.status).toBe(200);
    const listed = StaffOrganizationsResponseSchema.parse(body).organizations.find((org) => org.id === organizationId);
    expect(listed).toMatchObject({
      name: "Northwind Systems",
      emailDomain: "northwind.example",
      allowMembers: expect.any(Boolean),
      applicationStatus: "approved",
    });
    expect(listed?.memberCount).toBe((await team()).members.length);
    expect((await call("/staff/organizations")).res.status).toBe(401);
  });

  it("lists an organization's people, pending and removed included", async () => {
    const { res, body } = await call(`/staff/organizations/${organizationId}/members`, { staff: true });
    expect(res.status).toBe(200);
    const { organization, members } = StaffMembersResponseSchema.parse(body);
    expect(organization.id).toBe(organizationId);
    expect(members).toContainEqual(
      expect.objectContaining({
        email: "ada@northwind.example",
        status: "active",
        approvalStatus: "approved",
        mustChangePassword: false,
      }),
    );
    expect(new Set(members.map((m) => m.status))).toContain("removed");
    expect((await call(`/staff/organizations/${crypto.randomUUID()}/members`, { staff: true })).res.status).toBe(404);
  });
});

describe("organization subdomains", () => {
  it("acts for the organization of the subdomain the request comes from", async () => {
    const own = await call("/me", { cookie: adminCookie, origin: subdomain("northwind") });
    expect(own.res.headers.get("access-control-allow-origin")).toBe(subdomain("northwind"));
    expect(own.body.activeOrganization).toMatchObject({ id: organizationId, slug: "northwind" });
    expect((await call("/team", { cookie: adminCookie, origin: subdomain("northwind") })).res.status).toBe(200);
    // The portal's server names the subdomain in a header; it has no Origin.
    expect((await call("/team", { cookie: adminCookie, origin: null, workspace: "northwind" })).res.status).toBe(200);
  });

  it("never opens another organization's subdomain, whatever the session chose", async () => {
    const other = await call("/me", { cookie: adminCookie, origin: subdomain("quayside-labs") });
    expect(other.body.activeOrganization).toBeNull();
    const team = await call("/team", { cookie: adminCookie, origin: subdomain("quayside-labs") });
    expect(team.res.status).toBe(403);
    expect((await call("/team", { cookie: adminCookie, origin: null, workspace: "quayside-labs" })).res.status).toBe(
      403,
    );
  });
});
