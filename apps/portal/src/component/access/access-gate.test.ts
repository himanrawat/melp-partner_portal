import { describe, expect, it } from "vitest";
import { accessGate, type GateUser } from "./access-gate";

const user = (overrides: Partial<GateUser>): GateUser => ({
  approvalStatus: "approved",
  mustChangePassword: false,
  onboardingRequired: false,
  ...overrides,
});

describe("accessGate", () => {
  it("opens the workspace only for an approved account with its own password and a sent application", () => {
    expect(accessGate(user({}))).toBe("ready");
  });

  it("asks for a new password before anything else an approved partner sees", () => {
    expect(accessGate(user({ mustChangePassword: true, onboardingRequired: true }))).toBe("change-password");
  });

  it("asks for the partner application next, whether or not Melp has accepted yet", () => {
    expect(accessGate(user({ onboardingRequired: true }))).toBe("onboarding");
    expect(accessGate(user({ approvalStatus: "pending", onboardingRequired: true }))).toBe("onboarding");
  });

  it("keeps a pending request with a sent application on the waiting screen", () => {
    expect(accessGate(user({ approvalStatus: "pending" }))).toBe("waiting");
  });

  it("shows a declined account as closed, whatever else is unfinished", () => {
    expect(accessGate(user({ approvalStatus: "rejected" }))).toBe("closed");
    expect(accessGate(user({ approvalStatus: "rejected", mustChangePassword: true, onboardingRequired: true }))).toBe(
      "closed",
    );
  });
});
