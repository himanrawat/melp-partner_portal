import { describe, expect, it } from "vitest";
import { AddInfoRequestSchema, DealDetailSchema, DealListResponseSchema, RegisterRequestSchema } from "./deals.js";

const AT = "2026-12-11T09:00:00Z";
const ID = "3a1f5c7e-9b2d-4e6f-8a0c-1d3e5f7a9b01";
const summary = {
  id: ID,
  kind: "deal",
  direction: "outbound",
  favorite: false,
  company: "Northwind Test",
  title: "Pilot rollout",
  status: "in_review",
  protectionEndsAt: null,
  owner: "Ana Silva",
  updatedAt: AT,
};
const allowed = { allowed: true } as const;

const dealDetail = {
  ...summary,
  customer: { company: "Northwind Test", website: "https://northwind.example", country: "europe" },
  contact: { name: "Kim Lee", email: "kim@northwind.example", title: null },
  notes: null,
  submittedBy: "Ana Silva",
  submission: { state: "received", at: AT },
  review: { state: "in_review", dueBy: AT, decidedAt: null, reason: null, note: null },
  actions: { extend: false, createWorkspace: false, addInfo: false },
  activity: [],
  refreshedAt: AT,
  opportunity: {
    title: "Pilot rollout",
    description: "Team messaging pilot",
    seats: null,
    expectedCloseOn: "2027-03-01",
  },
  protection: {
    state: "not_started",
    startedAt: null,
    endsAt: null,
    extension: { days: 30, allowed: 1, used: 0, state: "none", reason: null },
  },
  workspace: { state: "not_available", url: null },
};

describe("DealListResponseSchema", () => {
  it("accepts a list with its counts, total, eligibility and refresh time", () => {
    const list = {
      items: [summary],
      counts: { inbound: 0, outbound: 1, favorites: 0 },
      total: 1,
      track: "reseller",
      eligibility: { deal: allowed, referral: { allowed: false, reason: "track" } },
      refreshedAt: AT,
    };
    expect(DealListResponseSchema.safeParse(list).success).toBe(true);
  });

  it("requires a reason when a kind is not allowed", () => {
    const list = {
      items: [],
      counts: { inbound: 0, outbound: 0, favorites: 0 },
      total: 0,
      track: null,
      eligibility: { deal: { allowed: false }, referral: allowed },
      refreshedAt: AT,
    };
    expect(DealListResponseSchema.safeParse(list).success).toBe(false);
  });
});

describe("DealDetailSchema review", () => {
  it("records a reason exactly for a rejection or conflict", () => {
    const review = (state: string, reason: string | null) => ({
      ...dealDetail,
      review: { ...dealDetail.review, state, decidedAt: AT, reason },
    });
    expect(DealDetailSchema.safeParse(review("rejected", null)).success).toBe(false);
    expect(DealDetailSchema.safeParse(review("conflict", null)).success).toBe(false);
    expect(DealDetailSchema.safeParse(review("in_review", "other")).success).toBe(false);
  });
});

describe("DealDetailSchema", () => {
  it("accepts a deal with protection and workspace", () => {
    expect(DealDetailSchema.safeParse(dealDetail).success).toBe(true);
  });

  it("requires the dates of protection that started", () => {
    const active = { ...dealDetail.protection, state: "active", startedAt: AT, endsAt: AT };
    expect(DealDetailSchema.safeParse({ ...dealDetail, protection: active }).success).toBe(true);
    expect(DealDetailSchema.safeParse({ ...dealDetail, protection: { ...active, endsAt: null } }).success).toBe(false);
    expect(
      DealDetailSchema.safeParse({ ...dealDetail, protection: { ...active, state: "expired", startedAt: null } })
        .success,
    ).toBe(false);
  });

  it("requires the url of a ready workspace", () => {
    expect(
      DealDetailSchema.safeParse({ ...dealDetail, workspace: { state: "ready", url: "https://chat.example/w/1" } })
        .success,
    ).toBe(true);
    expect(DealDetailSchema.safeParse({ ...dealDetail, workspace: { state: "ready", url: null } }).success).toBe(false);
  });

  it("keeps referrals to status only: no protection or workspace", () => {
    const { opportunity, protection, workspace, ...rest } = dealDetail;
    expect(opportunity && protection && workspace).toBeTruthy();
    expect(DealDetailSchema.safeParse({ ...rest, kind: "referral" }).success).toBe(true);
    expect(DealDetailSchema.safeParse({ ...rest, kind: "referral", protection }).success).toBe(false);
  });

  it("never reports more extensions used than the policy allows", () => {
    const protection = { ...dealDetail.protection, extension: { ...dealDetail.protection.extension, used: 2 } };
    expect(DealDetailSchema.safeParse({ ...dealDetail, protection }).success).toBe(false);
  });

  it("only links a workspace over https", () => {
    expect(
      DealDetailSchema.safeParse({ ...dealDetail, workspace: { state: "ready", url: "javascript:alert(1)" } }).success,
    ).toBe(false);
    expect(
      DealDetailSchema.safeParse({ ...dealDetail, workspace: { state: "ready", url: "https://app.melp.example/w/1" } })
        .success,
    ).toBe(true);
  });
});

describe("RegisterRequestSchema", () => {
  it("asks a deal for its opportunity and a referral for none", () => {
    const base = { customer: dealDetail.customer, contact: dealDetail.contact, notes: null };
    expect(
      RegisterRequestSchema.safeParse({ ...base, kind: "deal", opportunity: dealDetail.opportunity }).success,
    ).toBe(true);
    expect(RegisterRequestSchema.safeParse({ ...base, kind: "deal" }).success).toBe(false);
    expect(RegisterRequestSchema.safeParse({ ...base, kind: "referral" }).success).toBe(true);
  });

  it("rejects a contact without a valid email", () => {
    const request = {
      kind: "referral",
      customer: dealDetail.customer,
      contact: { ...dealDetail.contact, email: "nope" },
      notes: null,
    };
    expect(RegisterRequestSchema.safeParse(request).success).toBe(false);
  });
});

describe("AddInfoRequestSchema", () => {
  it("needs some text and keeps it within the notes limit", () => {
    expect(AddInfoRequestSchema.safeParse({ note: "  " }).success).toBe(false);
    expect(AddInfoRequestSchema.safeParse({ note: "n".repeat(2001) }).success).toBe(false);
    expect(AddInfoRequestSchema.safeParse({ note: " 40 seats " })).toEqual({
      success: true,
      data: { note: "40 seats" },
    });
  });
});
