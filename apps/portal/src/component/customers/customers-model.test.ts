import { describe, expect, it } from "vitest";
import { listPath } from "./customers-api";
import { failureKey } from "./customers-model";

describe("listPath", () => {
  it("leaves empty filters out", () => {
    expect(listPath({ status: null, q: "  " })).toBe("/customers");
    expect(listPath({ status: "active", q: " north wind " })).toBe("/customers?status=active&q=north+wind");
  });
});

describe("failureKey", () => {
  it("says why a read showed nothing", () => {
    expect(failureKey({ kind: "failed", status: 403, code: "forbidden" })).toBe("failDenied");
    expect(failureKey({ kind: "failed", status: 404, code: "not_found" })).toBe("failNotFound");
    expect(failureKey({ kind: "unauthenticated" })).toBe("failSession");
    expect(failureKey({ kind: "unavailable" })).toBe("failUnavailable");
  });
});

