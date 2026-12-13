import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiResult } from "../../lib/api/result";

vi.mock("server-only", () => ({}));
const apiGet = vi.fn<(path: string) => Promise<ApiResult<unknown>>>();
vi.mock("../../lib/api/server", () => ({ apiGet: (path: string) => apiGet(path) }));

const { loadDeals } = await import("./deals-source");

const list = {
  items: [],
  counts: { inbound: 0, outbound: 0, favorites: 0 },
  total: 0,
  track: null,
  eligibility: { deal: { allowed: true }, referral: { allowed: true } },
  refreshedAt: "2026-12-13T09:00:00Z",
};

describe("loadDeals", () => {
  beforeEach(() => apiGet.mockReset());

  it("reads the outbound tab and returns the list the API sends, even when empty", async () => {
    apiGet.mockResolvedValue({ kind: "ok", data: list });
    expect(await loadDeals()).toEqual({ status: "ready", data: list });
    expect(apiGet).toHaveBeenCalledWith("/deals?tab=outbound");
  });

  it("shows no access when this role may not see deals", async () => {
    apiGet.mockResolvedValue({ kind: "failed", status: 403, code: "forbidden" });
    expect(await loadDeals()).toEqual({ status: "noAccess" });
  });

  it("reports an outage or a fault instead of an empty list", async () => {
    for (const result of [
      { kind: "unavailable" },
      { kind: "failed", status: 500, code: "internal_error" },
      { kind: "unauthenticated" },
    ] as const) {
      apiGet.mockResolvedValue(result as ApiResult<unknown>);
      expect(await loadDeals()).toEqual({ status: "error", lastRefreshedAt: null });
    }
  });
});
