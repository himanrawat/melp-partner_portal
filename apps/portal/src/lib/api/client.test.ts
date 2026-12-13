import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { apiRead, requestHeaders } from "./client";

/** A response whose headers arrived but whose body breaks off. */
function brokenBody(status: number): Response {
  const res = new Response(null, { status });
  vi.spyOn(res, "text").mockRejectedValue(new TypeError("body stream interrupted"));
  return res;
}

describe("apiRead", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps a refusal's status when its body breaks off", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(brokenBody(403)));
    expect(await apiRead("/x", z.object({}))).toEqual({ kind: "failed", status: 403, code: null });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(brokenBody(401)));
    expect(await apiRead("/x", z.object({}))).toEqual({ kind: "unauthenticated" });
  });

  it("treats a success without its body as an outage", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(brokenBody(200)));
    expect(await apiRead("/x", z.object({}))).toEqual({ kind: "unavailable" });
  });

  it("treats a network failure as an outage", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    expect(await apiRead("/x", z.object({}))).toEqual({ kind: "unavailable" });
  });
});

describe("requestHeaders", () => {
  it("asks the API for the portal's language, so display text comes back in it", () => {
    expect(requestHeaders({ accept: "application/json" }, "ar")).toEqual({
      accept: "application/json",
      "accept-language": "ar",
    });
  });

  it("leaves the browser's default when the page has no language", () => {
    expect(requestHeaders({ accept: "application/json" }, null)).toEqual({ accept: "application/json" });
  });
});
