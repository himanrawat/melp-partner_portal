import { describe, expect, it } from "vitest";
import type { DealDetail, DealListResponse, Protection } from "@melp/contracts/draft";
import {
  extensionView,
  failureKey,
  nextAction,
  progressSteps,
  protectionLeft,
  toSummary,
  withFavorite,
  without,
} from "./deals-model";
import { toRequest, validate } from "./register-fields";

const AT = "2026-12-11T09:00:00Z";
const protection = (over: Partial<Protection> = {}, ext: Partial<Protection["extension"]> = {}): Protection => ({
  state: "active",
  startedAt: "2026-12-01T00:00:00Z",
  endsAt: "2027-01-01T00:00:00Z",
  extension: { days: 30, allowed: 1, used: 0, state: "none", reason: null, ...ext },
  ...over,
});

const deal: DealDetail = {
  id: "3a1f5c7e-9b2d-4e6f-8a0c-1d3e5f7a9b01",
  kind: "deal",
  direction: "outbound",
  favorite: false,
  company: "Northwind Test",
  title: "Pilot",
  status: "accepted",
  protectionEndsAt: "2027-01-01T00:00:00Z",
  owner: "Ana",
  updatedAt: AT,
  customer: { company: "Northwind Test", website: null, country: "europe" },
  contact: { name: "Kim", email: "kim@example.com", title: null },
  notes: null,
  submittedBy: "Ana",
  submission: { state: "received", at: AT },
  review: { state: "accepted", dueBy: null, decidedAt: AT, reason: null, note: null },
  actions: { extend: false, createWorkspace: true, addInfo: false },
  activity: [],
  refreshedAt: AT,
  opportunity: { title: "Pilot", description: "Rollout", seats: null, expectedCloseOn: null },
  protection: protection(),
  workspace: { state: "available", url: null },
};

describe("protectionLeft", () => {
  it("counts whole days to the API's end date, rounding up", () => {
    expect(protectionLeft(protection(), new Date("2026-12-31T12:00:00Z"))?.daysLeft).toBe(1);
    expect(protectionLeft(protection(), new Date("2027-02-01T00:00:00Z"))?.daysLeft).toBe(0);
  });
  it("has nothing to count before protection starts", () => {
    expect(
      protectionLeft(protection({ state: "not_started", startedAt: null, endsAt: null }), new Date(AT)),
    ).toBeNull();
  });
});

describe("extensionView", () => {
  it("offers the extension only when the API permits it", () => {
    expect(extensionView(protection(), true)).toBe("available");
    expect(extensionView(protection(), false)).toBe("unavailable");
  });
  it("follows the API's extension state, drawing no conclusion from the counts", () => {
    expect(extensionView(protection({}, { used: 1, state: "granted" }), false)).toBe("granted");
    expect(extensionView(protection({}, { used: 1, state: "none" }), false)).toBe("unavailable");
    expect(extensionView(protection({}, { state: "requested" }), false)).toBe("requested");
    expect(extensionView(protection({}, { state: "denied", reason: "not_permitted" }), false)).toBe("denied");
  });
});

describe("progressSteps", () => {
  it("keeps submission, review and workspace separate", () => {
    expect(progressSteps(deal).map((s) => [s.id, s.state])).toEqual([
      ["submission", "done"],
      ["review", "done"],
      ["workspace", "current"],
    ]);
  });
  it("gives a referral no workspace step", () => {
    const { opportunity, protection: p, workspace, ...rest } = deal;
    expect(opportunity && p && workspace).toBeTruthy();
    expect(progressSteps({ ...rest, kind: "referral" }).map((s) => s.id)).toEqual(["submission", "review"]);
  });
  it("marks a conflict as blocked", () => {
    expect(
      progressSteps({ ...deal, review: { ...deal.review, state: "conflict", reason: "other_partner_owns" } })[1]?.state,
    ).toBe("blocked");
  });
});

describe("nextAction", () => {
  it("follows the API's permitted actions", () => {
    expect(nextAction(deal)).toBe("createWorkspace");
    expect(nextAction({ ...deal, actions: { extend: true, createWorkspace: false, addInfo: false } })).toBe("extend");
    expect(nextAction({ ...deal, actions: { extend: false, createWorkspace: false, addInfo: true } })).toBe("addInfo");
    expect(
      nextAction({
        ...deal,
        actions: { extend: false, createWorkspace: false, addInfo: false },
        review: { ...deal.review, state: "waiting" },
      }),
    ).toBe("awaitReview");
  });
});

describe("without", () => {
  it("drops one record's entry and keeps the others", () => {
    expect(without({ a: 1, b: 2 }, "a")).toEqual({ b: 2 });
  });
});

describe("withFavorite", () => {
  const list: DealListResponse = {
    items: [toSummary(deal)],
    counts: { inbound: 0, outbound: 1, favorites: 0 },
    total: 1,
    track: null,
    eligibility: { deal: { allowed: true }, referral: { allowed: true } },
    refreshedAt: AT,
  };
  it("updates the row and the favorites count together", () => {
    const next = withFavorite(list, deal.id, true);
    expect(next.items[0]?.favorite).toBe(true);
    expect(next.counts.favorites).toBe(1);
    expect(withFavorite(next, deal.id, true)).toBe(next);
  });
});

describe("failureKey", () => {
  it("maps denials, conflicts and missing records to their own messages", () => {
    expect(failureKey({ kind: "failed", status: 403, code: "forbidden" })).toBe("failDenied");
    expect(failureKey({ kind: "failed", status: 409, code: "conflict" })).toBe("failConflict");
    expect(failureKey({ kind: "failed", status: 404, code: "not_found" })).toBe("failNotFound");
    expect(failureKey({ kind: "unavailable" })).toBe("failUnavailable");
  });
});

describe("registration fields", () => {
  const referral = {
    company: "Northwind Test",
    country: "europe",
    contactName: "Kim Lee",
    contactEmail: "kim@example.com",
  };
  it("asks a referral only for the customer and contact", () => {
    expect(validate("referral", referral)).toEqual({});
    expect(toRequest("referral", referral)?.kind).toBe("referral");
  });
  it("asks a deal for its opportunity too", () => {
    expect(validate("deal", referral)).toEqual({ title: "required", description: "required" });
    expect(toRequest("deal", referral)).toBeNull();
    expect(toRequest("deal", { ...referral, title: "Pilot", description: "Rollout", seats: "40" })?.kind).toBe("deal");
  });
  it("rejects invalid optional values but accepts them empty", () => {
    expect(
      validate("deal", { ...referral, title: "P", description: "D", seats: "4.5", website: "http://x.example" }),
    ).toEqual({ seats: "invalid", website: "invalid" });
    expect(validate("deal", { ...referral, title: "P", description: "D", seats: " ", website: "" })).toEqual({});
  });
  it("checks notes against the contract, so a long note is shown as an error instead of sending nothing", () => {
    const long = { ...referral, notes: "n".repeat(2001) };
    expect(validate("referral", long)).toEqual({ notes: "invalid" });
    expect(toRequest("referral", long)).toBeNull();
  });
});
