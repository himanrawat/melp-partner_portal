import { describe, expect, it } from "vitest";
import {
  BrandAssetsResponseSchema,
  BrandRequestListResponseSchema,
  type BrandAsset,
  type BrandRequest,
} from "@melp/contracts/draft";
import { addRequest, closeRevised, requestCounts, reviewSteps, stopUseState, withSent } from "./brand-model";
import { sample } from "./fixtures/brand";
import { toRequest, validate } from "./request-fields";

const NOW = new Date("2026-12-12T09:00:00Z");
const data = sample("sample", NOW);
const byStatus = (status: BrandRequest["status"]) => data.requests.items.find((r) => r.status === status)!;

describe("fixtures", () => {
  it("meet the draft contract for every sample", () => {
    for (const id of [
      "sample",
      "no_requests",
      "lockup_limited",
      "finish_onboarding",
      "await_approval",
      "none_published",
    ] as const) {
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

  it("no longer counts a request once a revision of it was sent", () => {
    const original = byStatus("changes_requested");
    const revision: BrandRequest = {
      ...byStatus("submitted"),
      id: "3c2b1a0f-4d5e-4f60-8a1b-000000000999",
      revises: original.id,
    };
    expect(requestCounts([revision, original]).open).toBe(1);
  });
});

describe("stopUseState", () => {
  const revocation = {
    revokedAt: "2026-12-10T09:00:00Z",
    revokedBy: "Sample approver",
    reason: "r",
    stopUseBy: "2026-12-17",
  };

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
    expect(
      addRequest(data.requests.items, fresh)
        .map((r) => r.id)
        .at(0),
    ).toBe(fresh.id);
    expect(addRequest([fresh], fresh)).toHaveLength(1);
  });
});

describe("request fields", () => {
  const assets: readonly BrandAsset[] = data.assets.items;
  const requestable = assets.find((a) => a.canRequest)!;
  const notRequestable = assets.find((a) => !a.canRequest)!;
  const values = { assetId: requestable.id, channel: "website", description: "On our partner page.", publishOn: "" };

  it("asks for every required field", () => {
    expect(validate({ assetId: "", channel: "", description: "  ", publishOn: "" }, assets)).toEqual({
      assetId: "required",
      channel: "required",
      description: "required",
    });
  });

  it("refuses an asset the API does not let this member request", () => {
    expect(validate({ ...values, assetId: notRequestable.id }, assets)).toEqual({ assetId: "unavailable" });
    expect(validate({ ...values, assetId: "gone" }, assets)).toEqual({ assetId: "unavailable" });
  });

  it("lets a revision keep its own asset after it has left the library", () => {
    const retired = "6f1e2d3c-4b5a-4987-8c6d-000000000099";
    expect(validate({ ...values, assetId: retired }, assets)).toEqual({ assetId: "unavailable" });
    expect(validate({ ...values, assetId: retired }, assets, retired)).toEqual({});
    // and only that asset: a revision can't switch to another one
    expect(validate(values, assets, retired)).toEqual({ assetId: "unavailable" });
    expect(
      toRequest({ ...values, assetId: retired }, assets, { id: byStatus("changes_requested").id, assetId: retired })
        ?.assetId,
    ).toBe(retired);
  });

  it("counts the intended use in user-perceived characters", () => {
    expect(validate({ ...values, description: "🇮🇳".repeat(2000) }, assets)).toEqual({});
    expect(validate({ ...values, description: "a".repeat(2001) }, assets)).toEqual({ description: "invalid" });
  });

  it("builds the request with a trimmed use, an optional day and the request it revises", () => {
    expect(toRequest({ ...values, description: "  Partner page  " }, assets, null)).toEqual({
      assetId: requestable.id,
      channel: "website",
      description: "Partner page",
      publishOn: null,
      revises: null,
    });
    const revises = byStatus("changes_requested");
    expect(toRequest({ ...values, assetId: revises.assetId, publishOn: "2027-01-05" }, assets, revises)?.revises).toBe(
      revises.id,
    );
    expect(toRequest({ ...values, channel: "" }, assets, null)).toBeNull();
  });
});

describe("withSent", () => {
  it("keeps a sent request the read does not include yet, and prefers the read's copy", () => {
    const items = data.requests.items;
    const fresh = { ...items[0]!, id: "6f1e2d3c-4b5a-4987-8c6d-000000000098" };
    expect(withSent(items, [fresh]).map((r) => r.id)).toEqual([fresh.id, ...items.map((r) => r.id)]);
    expect(withSent([fresh, ...items], [fresh])).toHaveLength(items.length + 1);
  });
});

describe("closeRevised", () => {
  it("closes a revised request for further revision", () => {
    const open = byStatus("changes_requested");
    expect(open.canRevise).toBe(true);
    expect(closeRevised(data.requests.items, new Set([open.id])).find((r) => r.id === open.id)?.canRevise).toBe(false);
  });
});
