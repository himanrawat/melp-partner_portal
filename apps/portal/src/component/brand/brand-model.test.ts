import { describe, expect, it } from "vitest";
import { BrandAssetsResponseSchema, BrandRequestListResponseSchema, type BrandAsset, type BrandRequest } from "@melp/contracts/draft";
import { addRequest, requestCounts, reviewSteps, stopUseState } from "./brand-model";
import { sample } from "./fixtures/brand";
import { toRequest, validate } from "./request-fields";

const NOW = new Date("2026-12-12T09:00:00Z");
const data = sample("sample", NOW);
const byStatus = (status: BrandRequest["status"]) => data.requests.items.find((r) => r.status === status)!;

describe("fixtures", () => {
  it("meet the draft contract for every sample", () => {
    for (const id of ["sample", "no_requests", "lockup_limited", "finish_onboarding", "await_approval", "none_published"] as const) {
      const s = sample(id, NOW);
      expect(BrandAssetsResponseSchema.safeParse(s.assets).success).toBe(true);
      expect(BrandRequestListResponseSchema.safeParse(s.requests).success).toBe(true);
    }
  });
});

describe("requestCounts", () => {
  it("counts open, approved and stop-use requests", () => {
    expect(requestCounts(data.requests.items)).toEqual({ open: 2, approved: 1, stopUse: 1 });
    expect(requestCounts([])).toEqual({ open: 0, approved: 0, stopUse: 0 });
  });
});

describe("stopUseState", () => {
  const revocation = { revokedAt: "2026-12-10T09:00:00Z", reason: "r", stopUseBy: "2026-12-17" };

  it("counts whole days left, with the day itself still due", () => {
    expect(stopUseState(revocation, "2026-12-12")).toEqual({ kind: "due", daysLeft: 5 });
    expect(stopUseState(revocation, "2026-12-17")).toEqual({ kind: "due", daysLeft: 0 });
    expect(stopUseState(revocation, "2026-12-18")).toEqual({ kind: "passed" });
  });
});

describe("reviewSteps", () => {
  const states = (r: BrandRequest) => reviewSteps(r).map((s) => s.state);

  it("shows review under way, a decision made, and a decision that stopped the use", () => {
    expect(states(byStatus("submitted"))).toEqual(["done", "current", "waiting"]);
    expect(states(byStatus("approved"))).toEqual(["done", "done", "done"]);
    expect(states(byStatus("changes_requested"))).toEqual(["done", "done", "blocked"]);
    expect(states(byStatus("declined"))).toEqual(["done", "done", "blocked"]);
    expect(states(byStatus("revoked"))).toEqual(["done", "done", "blocked"]);
  });
});

describe("addRequest", () => {
  it("puts the new request first without repeating it", () => {
    const fresh = { ...byStatus("submitted"), id: "5b8e2f14-7a3c-4d1e-9b2a-000000009999" };
    expect(addRequest(data.requests.items, fresh).map((r) => r.id).at(0)).toBe(fresh.id);
    expect(addRequest([fresh], fresh)).toHaveLength(1);
  });
});

describe("request fields", () => {
  const assets: readonly BrandAsset[] = data.assets.items;
  const requestable = assets.find((a) => a.canRequest)!;
  const notRequestable = assets.find((a) => !a.canRequest)!;
  const values = { assetId: requestable.id, channel: "website", description: "On our partner page.", publishOn: "" };

  it("asks for every required field", () => {
    expect(validate({ assetId: "", channel: "", description: "  ", publishOn: "" }, assets)).toEqual({ assetId: "required", channel: "required", description: "required" });
  });

  it("refuses an asset the API does not let this member request", () => {
    expect(validate({ ...values, assetId: notRequestable.id }, assets)).toEqual({ assetId: "unavailable" });
    expect(validate({ ...values, assetId: "gone" }, assets)).toEqual({ assetId: "unavailable" });
  });

  it("builds the request with a trimmed use, an optional day and the request it revises", () => {
    expect(toRequest({ ...values, description: "  Partner page  " }, assets, null)).toEqual({ assetId: requestable.id, channel: "website", description: "Partner page", publishOn: null, revises: null });
    const revises = byStatus("changes_requested").id;
    expect(toRequest({ ...values, publishOn: "2027-01-05" }, assets, revises)?.revises).toBe(revises);
    expect(toRequest({ ...values, channel: "" }, assets, null)).toBeNull();
  });
});
