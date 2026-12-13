import { describe, expect, it } from "vitest";
import { AffiliateLinksResponseSchema } from "@melp/contracts/draft";
import { addLink, linkTotals } from "./affiliates-model";
import { sample } from "./fixtures/affiliates";
import { toRequest, validate } from "./link-fields";

const NOW = new Date("2026-12-12T09:00:00Z");
const data = sample("sample", NOW);

describe("fixtures", () => {
  it("meet the draft contract for every sample", () => {
    for (const id of [
      "sample",
      "no_links",
      "no_policy",
      "cannot_create",
      "finish_onboarding",
      "await_approval",
      "track_not_eligible",
    ] as const) {
      expect(AffiliateLinksResponseSchema.safeParse(sample(id, NOW)).success).toBe(true);
    }
  });
});

describe("linkTotals", () => {
  it("sums only links with figures, and says how many those are", () => {
    expect(linkTotals(data.items)).toEqual({
      active: 3,
      counted: 2,
      total: 4,
      clicks: 1702,
      signUps: 109,
      conversions: 23,
    });
  });

  it("counts nothing as measured when no link has figures", () => {
    const pending = data.items.filter((l) => l.performance.state !== "ready");
    expect(linkTotals(pending)).toMatchObject({ counted: 0, clicks: 0 });
  });
});

describe("addLink", () => {
  it("puts the new link first without repeating it", () => {
    const fresh = { ...data.items[0]!, id: "4e3d2c1b-0a9f-4e8d-8c7b-000000009999" };
    expect(addLink(data.items, fresh).at(0)?.id).toBe(fresh.id);
    expect(addLink([fresh], fresh)).toHaveLength(1);
  });
});

describe("link fields", () => {
  it("asks for a name and a destination the API offers", () => {
    expect(validate({ name: " ", destinationId: "" }, data.destinations)).toEqual({
      name: "required",
      destinationId: "required",
    });
    expect(validate({ name: "Webinar", destinationId: "gone" }, data.destinations)).toEqual({
      destinationId: "unavailable",
    });
    expect(validate({ name: "x".repeat(81), destinationId: "home" }, data.destinations)).toEqual({ name: "invalid" });
  });

  it("builds the request with a trimmed name", () => {
    expect(toRequest({ name: "  Webinar  ", destinationId: "trial" }, data.destinations)).toEqual({
      name: "Webinar",
      destinationId: "trial",
    });
    expect(toRequest({ name: "", destinationId: "trial" }, data.destinations)).toBeNull();
  });
});
