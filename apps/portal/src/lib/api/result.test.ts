import { describe, expect, it } from "vitest";
import { MeResponseSchema } from "@melp/contracts";
import { toApiResult } from "./result";

const me = {
  user: {
    id: "7f9c2b1e-4a7d-4c55-9b0e-2f7c9d1a3b44",
    email: "priya@northwind.example",
    name: "Priya",
    approvalStatus: "pending",
    mustChangePassword: false,
    onboardingRequired: false,
  },
  activeOrganization: null,
  joinRequest: null,
};

describe("toApiResult", () => {
  it("returns parsed data for a 2xx that matches the contract", () => {
    expect(toApiResult(200, me, MeResponseSchema)).toEqual({ kind: "ok", data: me });
  });

  it("treats a 2xx that breaks the contract as unavailable, not as data", () => {
    expect(toApiResult(200, { user: null }, MeResponseSchema)).toEqual({ kind: "unavailable" });
    expect(toApiResult(200, undefined, MeResponseSchema)).toEqual({ kind: "unavailable" });
  });

  it("maps 401 to unauthenticated and 5xx to unavailable", () => {
    expect(toApiResult(401, undefined, MeResponseSchema)).toEqual({ kind: "unauthenticated" });
    expect(toApiResult(500, undefined, MeResponseSchema)).toEqual({ kind: "unavailable" });
    expect(toApiResult(503, { error: "x" }, MeResponseSchema)).toEqual({ kind: "unavailable" });
  });

  it("keeps the status and the contract's error code for other failures", () => {
    const body = { error: { code: "not_found", message: "Not found.", requestId: "req-1" } };
    expect(toApiResult(404, body, MeResponseSchema)).toEqual({ kind: "failed", status: 404, code: "not_found" });
    expect(toApiResult(403, { nope: true }, MeResponseSchema)).toEqual({ kind: "failed", status: 403, code: null });
  });
});
