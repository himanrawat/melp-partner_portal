import { describe, expect, it } from "vitest";
import {
  AffiliateLinkCreateSchema,
  AffiliateLinkSchema,
  AffiliateLinksResponseSchema,
  LinkPerformanceSchema,
} from "./affiliates.js";

const AT = "2026-12-12T09:00:00Z";
const ID = (n: number) => `7d6c5b4a-3e2f-4a10-9b8c-${String(n).padStart(12, "0")}`;
const destination = { id: "pricing", label: "Pricing page" };
const link = {
  id: ID(1),
  name: "Spring newsletter",
  destination,
  url: "https://go.example/a1",
  status: "active",
  performance: { state: "pending" },
  createdAt: AT,
};
const response = {
  eligibility: { eligible: true },
  canCreate: true,
  destinations: [destination],
  attribution: { windowDays: 30 },
  items: [link],
  refreshedAt: AT,
};

describe("LinkPerformanceSchema", () => {
  it("accepts pending, failed and counts that narrow at each stage", () => {
    expect(LinkPerformanceSchema.safeParse({ state: "pending" }).success).toBe(true);
    expect(LinkPerformanceSchema.safeParse({ state: "failed" }).success).toBe(true);
    expect(
      LinkPerformanceSchema.safeParse({ state: "ready", clicks: 10, signUps: 3, conversions: 1, refreshedAt: AT })
        .success,
    ).toBe(true);
  });

  it("refuses a stage larger than the one before", () => {
    expect(
      LinkPerformanceSchema.safeParse({ state: "ready", clicks: 2, signUps: 3, conversions: 0, refreshedAt: AT })
        .success,
    ).toBe(false);
    expect(
      LinkPerformanceSchema.safeParse({ state: "ready", clicks: 5, signUps: 1, conversions: 2, refreshedAt: AT })
        .success,
    ).toBe(false);
  });
});

describe("AffiliateLinkSchema", () => {
  it("refuses a tracking link that is not HTTPS", () => {
    expect(AffiliateLinkSchema.safeParse(link).success).toBe(true);
    expect(AffiliateLinkSchema.safeParse({ ...link, url: "http://go.example/a1" }).success).toBe(false);
    expect(AffiliateLinkSchema.safeParse({ ...link, url: "javascript:alert(1)" }).success).toBe(false);
  });
});

describe("AffiliateLinksResponseSchema", () => {
  it("accepts an eligible organization and an ineligible one with nothing to show", () => {
    expect(AffiliateLinksResponseSchema.safeParse(response).success).toBe(true);
    expect(
      AffiliateLinksResponseSchema.safeParse({
        ...response,
        eligibility: { eligible: false, reason: "track_not_eligible" },
        canCreate: false,
        items: [],
      }).success,
    ).toBe(true);
  });

  it("gives an ineligible organization no links and no way to create one", () => {
    expect(
      AffiliateLinksResponseSchema.safeParse({
        ...response,
        eligibility: { eligible: false, reason: "await_approval" },
        canCreate: false,
      }).success,
    ).toBe(false);
    expect(
      AffiliateLinksResponseSchema.safeParse({
        ...response,
        eligibility: { eligible: false, reason: "await_approval" },
        items: [],
      }).success,
    ).toBe(false);
  });

  it("offers creation only with a destination, and lists each link once", () => {
    expect(AffiliateLinksResponseSchema.safeParse({ ...response, destinations: [] }).success).toBe(false);
    expect(AffiliateLinksResponseSchema.safeParse({ ...response, items: [link, link] }).success).toBe(false);
  });
});

describe("AffiliateLinkCreateSchema", () => {
  it("trims the name and refuses an empty one", () => {
    expect(AffiliateLinkCreateSchema.parse({ name: "  Webinar  ", destinationId: "pricing" }).name).toBe("Webinar");
    expect(AffiliateLinkCreateSchema.safeParse({ name: "  ", destinationId: "pricing" }).success).toBe(false);
  });
});

describe("link names", () => {
  it("count user-perceived characters, not UTF-16 units", () => {
    const emoji = "👩🏽‍💻".repeat(80);
    expect(AffiliateLinkCreateSchema.safeParse({ name: emoji, destinationId: "pricing" }).success).toBe(true);
    expect(AffiliateLinkSchema.safeParse({ ...link, name: emoji }).success).toBe(true);
    expect(AffiliateLinkCreateSchema.safeParse({ name: "a".repeat(81), destinationId: "pricing" }).success).toBe(false);
  });
});
