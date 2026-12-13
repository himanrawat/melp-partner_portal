import { describe, expect, it } from "vitest";
import { toSwitchOutcome } from "./switch-account";

const org = {
  id: "3b2f1c9e-8d7a-4e6b-9c5d-1a2b3c4d5e6f",
  name: "Fictional Partner A",
  slug: "fictional-partner-a",
  role: "partner_admin" as const,
};

describe("toSwitchOutcome", () => {
  it("switches on success", () => {
    expect(toSwitchOutcome({ kind: "ok", data: org })).toEqual({ kind: "switched", organization: org });
  });

  it("reads 404 as a membership that is gone", () => {
    expect(toSwitchOutcome({ kind: "failed", status: 404, code: "not_found" })).toEqual({ kind: "no-longer-member" });
  });

  it("sends a 401 to sign-in", () => {
    expect(toSwitchOutcome({ kind: "unauthenticated" })).toEqual({ kind: "session-ended" });
  });

  it("keeps other failures and outages generic", () => {
    expect(toSwitchOutcome({ kind: "failed", status: 400, code: "validation_failed" })).toEqual({ kind: "failed" });
    expect(toSwitchOutcome({ kind: "unavailable" })).toEqual({ kind: "failed" });
  });
});
