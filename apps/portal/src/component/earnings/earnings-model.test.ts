import { describe, expect, it } from "vitest";
import { ledgerPath } from "./earnings-api";
import { failureKey, isAccessLoss } from "./earnings-model";

describe("ledgerPath", () => {
  it("leaves empty filters out", () => {
    expect(ledgerPath({ status: null, cursor: null })).toBe("/ledger");
    expect(ledgerPath({ status: "held", cursor: "abc=" })).toBe("/ledger?status=held&cursor=abc%3D");
  });
});

describe("failureKey", () => {
  it("says why a read showed nothing", () => {
    expect(failureKey({ kind: "failed", status: 403, code: "forbidden" })).toBe("failDenied");
    expect(failureKey({ kind: "failed", status: 404, code: "not_found" })).toBe("failUnavailable");
    expect(failureKey({ kind: "unauthenticated" })).toBe("failSession");
    expect(failureKey({ kind: "unavailable" })).toBe("failUnavailable");
  });

  it("treats a lost session or a denial as the end of all access", () => {
    expect(isAccessLoss("failSession")).toBe(true);
    expect(isAccessLoss("failDenied")).toBe(true);
    expect(isAccessLoss("failUnavailable")).toBe(false);
  });
});
