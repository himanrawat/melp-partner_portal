import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiResult } from "../../lib/api/result";

vi.mock("server-only", () => ({}));
const apiGet = vi.fn<() => Promise<ApiResult<unknown>>>();
vi.mock("../../lib/api/server", () => ({ apiGet: () => apiGet() }));

const { loadTeam } = await import("./team-source");

const team = { members: [], joinRequests: [], allowMembers: true, refreshedAt: "2026-12-11T09:00:00Z" };

describe("loadTeam", () => {
  beforeEach(() => apiGet.mockReset());

  it("returns the team the API sends", async () => {
    apiGet.mockResolvedValue({ kind: "ok", data: team });
    expect(await loadTeam()).toEqual({ status: "ready", data: team });
  });

  it("has no team source when this role may not read it", async () => {
    apiGet.mockResolvedValue({ kind: "failed", status: 403, code: "forbidden" });
    expect(await loadTeam()).toEqual({ status: "ready", data: null });
  });

  it("reports an outage instead of an empty team", async () => {
    apiGet.mockResolvedValue({ kind: "unavailable" });
    expect(await loadTeam()).toEqual({ status: "error", lastRefreshedAt: null });
    apiGet.mockResolvedValue({ kind: "failed", status: 400, code: null });
    expect(await loadTeam()).toEqual({ status: "error", lastRefreshedAt: null });
    // The endpoint is served: a 404 is a fault, not a missing feature.
    apiGet.mockResolvedValue({ kind: "failed", status: 404, code: null });
    expect(await loadTeam()).toEqual({ status: "error", lastRefreshedAt: null });
  });
});
