import "reflect-metadata";
import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  ActionsResponseSchema,
  DealDetailSchema,
  DealListResponseSchema,
  OUTBOX_REGISTRY,
  RuleCorrectionViewSchema,
  RuleImpactSchema,
  RuleVersionViewSchema,
  StaffDealDetailSchema,
  StaffDealsResponseSchema,
} from "@melp/contracts";
import { createTestDatabase, type TestDatabase } from "@melp/db/testing";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../../app.module.js";
import { configureApp } from "../../platform/http/configure-app.js";
import { createSignedInAccount, TEST_PORTAL } from "../../test-fixtures/accounts.js";
import { notificationConsumers } from "../notifications/notification-consumers.js";

/*
 * Deals and referrals end to end (docs/PHASES.md B-4) under the real logins.
 * Every rule value below is a test fixture, not one of Melp's terms.
 */
const STAFF_TOKEN = "deals-integration-staff-token-32-characters";
const AUTHOR = randomUUID();
const APPROVER = randomUUID();
const POLICY = { responseBusinessDays: 2, protectionDays: 30, extensionDays: 10, maxExtensions: 1 };
const CALENDAR = { timeZone: "UTC", weekendDays: [0, 6], holidays: [] };

let db: TestDatabase;
let app: INestApplication;
let base: string;
let notifyPool: pg.Pool;
let orgA: string;
let orgB: string;
let sales: string;
let finance: string;
let salesB: string;
let noOrg: string;

type Init = Readonly<{ method?: string; body?: unknown; cookie?: string; staff?: boolean; actor?: string | null }>;

async function call(path: string, init: Init = {}) {
  const headers: Record<string, string> = { origin: TEST_PORTAL };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.cookie) headers.cookie = init.cookie;
  if (init.staff) headers.authorization = `Bearer ${STAFF_TOKEN}`;
  if (init.staff && init.actor !== null) headers["x-melp-staff-actor"] = init.actor ?? AUTHOR;
  const res = await fetch(`${base}${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : undefined };
}

const deal = (company: string, website: string | null = null) => ({
  kind: "deal",
  customer: { company, website, country: "united-kingdom" },
  contact: { name: "Test Contact", email: "contact@example.test", title: null },
  opportunity: { title: "Test opportunity", description: "Test fixture", seats: 10, expectedCloseOn: null },
  notes: null,
});

const register = async (cookie: string, body: unknown) => {
  const res = await call("/deals", { method: "POST", cookie, body });
  expect(res.status).toBe(201);
  return DealDetailSchema.parse(res.body);
};

/** Drafts, submits and approves a program-wide rule as two different staff members. */
async function approveProgramRule(kind: "deal_policy" | "business_calendar", payload: unknown) {
  const sets = await call("/staff/rules", { staff: true });
  let set = sets.body.sets.find(
    (s: { kind: string; scopeLevel: string }) => s.kind === kind && s.scopeLevel === "program",
  );
  if (!set) {
    const created = await call("/staff/rules/sets", {
      method: "POST",
      staff: true,
      body: { kind, scopeLevel: "program", scopeKey: "program" },
    });
    expect(created.status).toBe(200);
    set = created.body;
  }
  const draft = await call(`/staff/rules/sets/${set.id}/versions`, { method: "POST", staff: true, body: { payload } });
  expect(draft.status).toBe(200);
  expect((await call(`/staff/rules/versions/${draft.body.id}/submit`, { method: "POST", staff: true })).status).toBe(
    200,
  );
  const approved = await call(`/staff/rules/versions/${draft.body.id}/approve`, {
    method: "POST",
    staff: true,
    actor: APPROVER,
    body: { effectiveFrom: null, reasonCode: "test_fixture" },
  });
  expect(approved.status).toBe(200);
  return RuleVersionViewSchema.parse(approved.body);
}

/** Runs every notifications consumer over the events written so far, as the worker would. */
async function runConsumers() {
  const events = await db.owner.query<{ id: string; topic: string }>("SELECT id, topic FROM outbox_event ORDER BY id");
  for (const consumer of notificationConsumers(notifyPool, OUTBOX_REGISTRY)) {
    for (const event of events.rows) {
      const registration = Object.values(OUTBOX_REGISTRY).find((r) => r.event.topic === event.topic);
      if (registration?.consumers.includes((consumer as unknown as { name: string }).name)) {
        await consumer.process({ eventId: event.id } as never);
      }
    }
  }
}

beforeAll(async () => {
  db = await createTestDatabase();
  const orgs = await db.owner.query<{ id: string }>(
    "INSERT INTO organization (name) VALUES ('Deals A'), ('Deals B') RETURNING id",
  );
  [orgA, orgB] = orgs.rows.map((r) => r.id) as [string, string];
  await db.owner.query(
    `INSERT INTO partner_application (organization_id, status, answers, track)
     VALUES ($1, 'approved', '{}', 'referral'), ($2, 'approved', '{}', 'reseller')`,
    [orgA, orgB],
  );
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = db.urls.app;
  process.env.AUTH_DATABASE_URL = db.urls.auth;
  process.env.BETTER_AUTH_SECRET = "integration-test-secret-at-least-32-chars";
  process.env.PORTAL_ORIGIN = TEST_PORTAL;
  process.env.MELP_STAFF_API_TOKEN = STAFF_TOKEN;
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(0);
  base = (await app.getUrl()).replace("[::1]", "localhost");
  notifyPool = new pg.Pool({ connectionString: db.urls.notify, max: 2 });

  const people = {
    sales: await createSignedInAccount(app, base, { email: "sales@deals-a.example", name: "Sam Sales" }),
    finance: await createSignedInAccount(app, base, { email: "finance@deals-a.example", name: "Fin" }),
    salesB: await createSignedInAccount(app, base, { email: "sales@deals-b.example", name: "Bo" }),
    noOrg: await createSignedInAccount(app, base, { email: "nobody@example.com", name: "Nobody" }),
  };
  await db.owner.query(
    `INSERT INTO organization_membership (organization_id, user_id, role, status)
     VALUES ($1, $3, 'partner_sales', 'active'), ($1, $4, 'partner_finance', 'active'), ($2, $5, 'partner_sales', 'active')`,
    [orgA, orgB, people.sales.id, people.finance.id, people.salesB.id],
  );
  sales = people.sales.cookie;
  finance = people.finance.cookie;
  salesB = people.salesB.cookie;
  noOrg = people.noOrg.cookie;
});

afterAll(async () => {
  await notifyPool?.end();
  await app?.close();
  await db?.drop();
  delete process.env.MELP_STAFF_API_TOKEN;
});

describe("partner deals: empty, denied and error cases", () => {
  it("serves an empty, contract-valid list to a sales rep", async () => {
    const res = await call("/deals", { cookie: sales });
    expect(res.status).toBe(200);
    const list = DealListResponseSchema.parse(res.body);
    expect(list).toMatchObject({
      items: [],
      total: 0,
      counts: { inbound: 0, outbound: 0, favorites: 0 },
      track: "referral",
      eligibility: { deal: { allowed: true }, referral: { allowed: true } },
    });
  });

  it("refuses no session (401), no organization and a role without deals (403)", async () => {
    expect((await call("/deals")).status).toBe(401);
    expect((await call("/deals", { cookie: noOrg })).status).toBe(403);
    expect((await call("/deals", { cookie: finance })).status).toBe(403);
    expect((await call("/deals", { method: "POST", cookie: finance, body: deal("Nope") })).status).toBe(403);
  });

  it("refuses an invalid registration or query (400) and an unknown id (404)", async () => {
    const res = await call("/deals", { method: "POST", cookie: sales, body: { ...deal("x"), kind: "lead" } });
    expect(res.status).toBe(400);
    expect((await call("/deals?tab=everything", { cookie: sales })).status).toBe(400);
    expect((await call(`/deals/${randomUUID()}`, { cookie: sales })).status).toBe(404);
    expect((await call("/deals/not-a-uuid", { cookie: sales })).status).toBe(400);
  });
});

describe("registering without approved rules", () => {
  it("records the deal with no review target and nothing invented", async () => {
    const detail = await register(sales, deal("Unruled Ltd"));
    expect(detail).toMatchObject({
      kind: "deal",
      status: "submitted",
      owner: "Sam Sales",
      review: { state: "waiting", dueBy: null },
      protection: { state: "not_started", extension: null },
      actions: { extend: false, createWorkspace: false, addInfo: false },
    });
    expect(detail.activity.map((a) => [a.event, a.actor.kind, a.actor.name])).toEqual([
      ["submitted", "partner", "Sam Sales"],
    ]);
    const audit = await db.owner.query("SELECT action FROM audit_event WHERE target_id = $1", [detail.id]);
    expect(audit.rows).toEqual([{ action: "deal.registered" }]);
    const event = await db.owner.query(
      "SELECT organization_id, payload FROM outbox_event WHERE topic = 'deals.submitted'",
    );
    expect(event.rows).toEqual([
      {
        organization_id: orgA,
        payload: { dealId: detail.id, kind: "deal", customer: "Unruled Ltd", reviewDueAt: null },
      },
    ]);
  });

  it("refuses Melp's acceptance until a deal policy is approved (422), and changes nothing", async () => {
    const list = DealListResponseSchema.parse((await call("/deals", { cookie: sales })).body);
    const id = list.items[0]!.id;
    const res = await call(`/staff/deals/${id}/decision`, {
      method: "POST",
      staff: true,
      body: { decision: "accepted", note: null },
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("rule_not_found");
    expect((await call(`/deals/${id}`, { cookie: sales })).body.status).toBe("submitted");
  });
});

describe("the commercial-rules lifecycle", () => {
  it("never lets the author approve, and shows the impact before approval", async () => {
    const created = await call("/staff/rules/sets", {
      method: "POST",
      staff: true,
      body: { kind: "deal_policy", scopeLevel: "program", scopeKey: "program" },
    });
    expect(created.status).toBe(200);
    const draft = await call(`/staff/rules/sets/${created.body.id}/versions`, {
      method: "POST",
      staff: true,
      body: { payload: POLICY },
    });
    await call(`/staff/rules/versions/${draft.body.id}/submit`, { method: "POST", staff: true });
    const impact = RuleImpactSchema.parse(
      (await call(`/staff/rules/versions/${draft.body.id}/impact`, { staff: true })).body,
    );
    expect(impact).toMatchObject({ current: null, affected: { organizations: 2, openRegistrations: 1 } });
    expect(impact.changes.map((c) => c.field)).toEqual(Object.keys(POLICY).sort((a, b) => a.localeCompare(b)));

    const byAuthor = await call(`/staff/rules/versions/${draft.body.id}/approve`, {
      method: "POST",
      staff: true,
      body: { effectiveFrom: null, reasonCode: "test_fixture" },
    });
    expect(byAuthor.status).toBe(409);
    const approved = await call(`/staff/rules/versions/${draft.body.id}/approve`, {
      method: "POST",
      staff: true,
      actor: APPROVER,
      body: { effectiveFrom: null, reasonCode: "test_fixture" },
    });
    expect(approved.status).toBe(200);
    expect(RuleVersionViewSchema.parse(approved.body)).toMatchObject({
      status: "approved",
      approvedBy: APPROVER,
      effectiveTo: null,
    });
  });

  it("refuses a bad payload, a past start and a missing staff actor", async () => {
    const sets = (await call("/staff/rules", { staff: true })).body.sets;
    const set = sets.find((s: { kind: string }) => s.kind === "deal_policy");
    const bad = await call(`/staff/rules/sets/${set.id}/versions`, {
      method: "POST",
      staff: true,
      body: { payload: { ...POLICY, protectionDays: 0 } },
    });
    expect(bad.status).toBe(400);
    const noActor = await call(`/staff/rules/sets/${set.id}/versions`, {
      method: "POST",
      staff: true,
      actor: null,
      body: { payload: POLICY },
    });
    expect(noActor.status).toBe(400);
    const draft = await call(`/staff/rules/sets/${set.id}/versions`, {
      method: "POST",
      staff: true,
      body: { payload: POLICY },
    });
    await call(`/staff/rules/versions/${draft.body.id}/submit`, { method: "POST", staff: true });
    const past = await call(`/staff/rules/versions/${draft.body.id}/approve`, {
      method: "POST",
      staff: true,
      actor: APPROVER,
      body: { effectiveFrom: "2000-01-01T00:00:00Z", reasonCode: "test_fixture" },
    });
    expect(past.status).toBe(400);
    expect((await call("/staff/rules")).status).toBe(401);
  });

  it("schedules a successor without overlap and withdraws it before it starts", async () => {
    const sets = (await call("/staff/rules", { staff: true })).body.sets;
    const set = sets.find((s: { kind: string }) => s.kind === "deal_policy");
    const draft = await call(`/staff/rules/sets/${set.id}/versions`, {
      method: "POST",
      staff: true,
      body: { payload: { ...POLICY, protectionDays: 60 } },
    });
    await call(`/staff/rules/versions/${draft.body.id}/submit`, { method: "POST", staff: true });
    const start = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const future = await call(`/staff/rules/versions/${draft.body.id}/approve`, {
      method: "POST",
      staff: true,
      actor: APPROVER,
      body: { effectiveFrom: start, reasonCode: "test_fixture" },
    });
    expect(future.status).toBe(200);
    const current = () =>
      call("/staff/rules", { staff: true }).then((r) =>
        r.body.sets
          .find((s: { id: string }) => s.id === set.id)
          .versions.find((v: { version: number; status: string }) => v.version === 1),
      );
    expect((await current()).effectiveTo).toBe(start);
    const withdrawn = await call(`/staff/rules/versions/${draft.body.id}/withdraw`, {
      method: "POST",
      staff: true,
      body: { reasonCode: "changed_mind" },
    });
    expect(withdrawn.status).toBe(200);
    expect((await current()).effectiveTo).toBeNull();
  });
});

describe("registering and deciding with approved rules", () => {
  let accepted: string;

  it("sets the review target from the approved policy and calendar", async () => {
    await approveProgramRule("business_calendar", CALENDAR);
    const detail = await register(sales, deal("Ruled Corp", "https://www.ruled.example/about"));
    expect(detail.review.dueBy).not.toBeNull();
    expect(new Date(detail.review.dueBy!).getTime()).toBeGreaterThan(Date.now());
    accepted = detail.id;
  });

  it("starts Melp's manual review, then accepts with protection from the policy and names the staff member", async () => {
    const review = await call(`/staff/deals/${accepted}/review`, { method: "POST", staff: true });
    expect(StaffDealDetailSchema.parse(review.body)).toMatchObject({ status: "in_review", conflicts: [] });
    const res = await call(`/staff/deals/${accepted}/decision`, {
      method: "POST",
      staff: true,
      body: { decision: "accepted", note: null },
    });
    expect(res.status).toBe(200);
    const detail = DealDetailSchema.parse((await call(`/deals/${accepted}`, { cookie: sales })).body);
    expect(detail).toMatchObject({
      status: "accepted",
      review: { state: "accepted", reason: null },
      protection: {
        state: "active",
        extension: { days: POLICY.extensionDays, allowed: POLICY.maxExtensions, used: 0 },
      },
    });
    if (detail.kind !== "deal") throw new Error("expected a deal");
    const days = (Date.parse(detail.protection.endsAt!) - Date.parse(detail.protection.startedAt!)) / 86_400_000;
    expect(days).toBe(POLICY.protectionDays);
    const audit = await db.owner.query(
      "SELECT action, staff_actor_id, actor_kind FROM audit_event WHERE target_id = $1 ORDER BY occurred_at",
      [accepted],
    );
    expect(audit.rows.slice(1)).toEqual([
      { action: "deal.review_started", staff_actor_id: AUTHOR, actor_kind: "staff_token" },
      { action: "deal.accepted", staff_actor_id: AUTHOR, actor_kind: "staff_token" },
    ]);
    expect(
      (
        await call(`/staff/deals/${accepted}/decision`, {
          method: "POST",
          staff: true,
          body: { decision: "accepted", note: null },
        })
      ).status,
    ).toBe(409);
  });

  it("shows the other partner's protection in conflict review and refuses a second owner", async () => {
    const other = await register(salesB, deal("ruled corp", "https://ruled.example"));
    const staffView = StaffDealDetailSchema.parse((await call(`/staff/deals/${other.id}`, { staff: true })).body);
    expect(staffView.conflicts).toEqual([
      expect.objectContaining({ id: accepted, organizationName: "Deals A", status: "accepted" }),
    ]);
    const accept = await call(`/staff/deals/${other.id}/decision`, {
      method: "POST",
      staff: true,
      body: { decision: "accepted", note: null },
    });
    expect(accept.status).toBe(409);
    const missingReason = await call(`/staff/deals/${other.id}/decision`, {
      method: "POST",
      staff: true,
      body: { decision: "conflict", note: null },
    });
    expect(missingReason.status).toBe(400);
    const conflict = await call(`/staff/deals/${other.id}/decision`, {
      method: "POST",
      staff: true,
      body: { decision: "conflict", reason: "other_partner_owns", note: "Protected for another partner." },
    });
    expect(conflict.status).toBe(200);
    const seen = DealDetailSchema.parse((await call(`/deals/${other.id}`, { cookie: salesB })).body);
    expect(seen.review).toMatchObject({ state: "conflict", reason: "other_partner_owns" });
  });

  it("never shows one partner another partner's deal", async () => {
    expect((await call(`/deals/${accepted}`, { cookie: salesB })).status).toBe(404);
    const listB = DealListResponseSchema.parse((await call("/deals", { cookie: salesB })).body);
    expect(listB.items.map((d) => d.company)).toEqual(["ruled corp"]);
  });

  it("lists staff work by status", async () => {
    const res = StaffDealsResponseSchema.parse((await call("/staff/deals?status=submitted", { staff: true })).body);
    expect(res.items.map((d) => d.company)).toEqual(["Unruled Ltd"]);
  });

  it("corrects a protection only with a second staff member, keeping the terms before and after", async () => {
    const policy = await approveProgramRule("deal_policy", { ...POLICY, protectionDays: 45 });
    const proposed = await call("/staff/rules/corrections", {
      method: "POST",
      staff: true,
      body: { dealId: accepted, ruleVersionId: policy.id, reasonCode: "policy_updated" },
    });
    expect(proposed.status).toBe(200);
    const correction = RuleCorrectionViewSchema.parse(proposed.body);
    expect(correction.status).toBe("proposed");
    const self = await call(`/staff/rules/corrections/${correction.id}/apply`, { method: "POST", staff: true });
    expect(self.status).toBe(409);
    const applied = await call(`/staff/rules/corrections/${correction.id}/apply`, {
      method: "POST",
      staff: true,
      actor: APPROVER,
    });
    expect(applied.status).toBe(200);
    const detail = DealDetailSchema.parse((await call(`/deals/${accepted}`, { cookie: sales })).body);
    if (detail.kind !== "deal") throw new Error("expected a deal");
    expect(detail.protection.endsAt).toBe(RuleCorrectionViewSchema.parse(applied.body).after.endsAt);
    const stored = await db.owner.query("SELECT status, before, after FROM rule_correction WHERE id = $1", [
      correction.id,
    ]);
    expect(stored.rows[0]).toMatchObject({ status: "applied", before: correction.before, after: correction.after });
  });
});

describe("favorites, filters, search and referrals", () => {
  it("keeps a favorite per person and filters by tab, status and search", async () => {
    const list = DealListResponseSchema.parse((await call("/deals", { cookie: sales })).body);
    const target = list.items.find((d) => d.company === "Unruled Ltd")!;
    const fav = await call(`/deals/${target.id}/favorite`, { method: "PUT", cookie: sales, body: { favorite: true } });
    expect(DealDetailSchema.parse(fav.body).favorite).toBe(true);
    const favorites = DealListResponseSchema.parse((await call("/deals?tab=favorites", { cookie: sales })).body);
    expect(favorites.items.map((d) => d.id)).toEqual([target.id]);
    expect(favorites.counts).toMatchObject({ outbound: 2, favorites: 1 });
    const accepted = DealListResponseSchema.parse((await call("/deals?status=accepted", { cookie: sales })).body);
    expect(accepted.items.map((d) => d.company)).toEqual(["Ruled Corp"]);
    const search = DealListResponseSchema.parse((await call("/deals?q=unrul", { cookie: sales })).body);
    expect(search.items.map((d) => d.company)).toEqual(["Unruled Ltd"]);
    const wildcard = DealListResponseSchema.parse((await call("/deals?q=%25", { cookie: sales })).body);
    expect(wildcard.items).toEqual([]);
    await call(`/deals/${target.id}/favorite`, { method: "PUT", cookie: sales, body: { favorite: false } });
    expect(DealListResponseSchema.parse((await call("/deals?tab=favorites", { cookie: sales })).body).items).toEqual(
      [],
    );
  });

  it("registers a referral, which has no protection or workspace", async () => {
    const referral = await register(sales, {
      kind: "referral",
      customer: { company: "Referred Co", website: null, country: "india" },
      contact: { name: "Test Contact", email: "contact@example.test", title: null },
      notes: "Warm introduction",
    });
    expect(referral).toMatchObject({ kind: "referral", status: "submitted", notes: "Warm introduction" });
    expect(referral).not.toHaveProperty("protection");
  });
});

describe("Action Center items from deal and rule events", () => {
  it("adds Melp's pending decisions, protection expiry and rule notices once, and closes what Melp decided", async () => {
    await runConsumers();
    await runConsumers();
    const actions = ActionsResponseSchema.parse((await call("/actions", { cookie: sales })).body);
    const types = actions.items.map((item) => item.type).sort((a, b) => a.localeCompare(b));
    expect(types.filter((t) => t === "deals.awaiting_decision")).toHaveLength(2);
    expect(types.filter((t) => t === "deals.protection_expiring")).toHaveLength(1);
    expect(types.filter((t) => t === "deals.terms_changed").length).toBeGreaterThan(0);
    const expiring = actions.items.find((item) => item.type === "deals.protection_expiring");
    expect(expiring?.params).toEqual({ dealId: expect.any(String), customer: "Ruled Corp" });
    const actionsB = ActionsResponseSchema.parse((await call("/actions", { cookie: salesB })).body);
    expect(actionsB.items.some((item) => item.type === "deals.awaiting_decision")).toBe(false);
  });
});
