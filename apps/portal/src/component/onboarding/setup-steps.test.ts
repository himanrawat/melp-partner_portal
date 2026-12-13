import { describe, expect, it } from "vitest";
import { sampleOnboarding } from "./fixtures/onboarding";
import { modalStep, setupSteps } from "./modal-steps";
import { agreementPrefill, toAcceptance, validateAgreement, validatePayout } from "./setup-fields";

const NOW = new Date("2026-12-11T09:00:00Z");

describe("modalStep", () => {
  it("asks for the application, then waits for Melp", () => {
    expect(modalStep(sampleOnboarding("apply", NOW), false)).toBe("application");
    expect(modalStep(sampleOnboarding("review", NOW), false)).toBe("done");
  });

  it("asks for the agreement and payout details once approved", () => {
    expect(modalStep(sampleOnboarding("agreement", NOW), false)).toBe("agreement");
    expect(modalStep(sampleOnboarding("payout", NOW), false)).toBe("payout");
    expect(modalStep(sampleOnboarding("deferred", NOW), false)).toBe("done");
  });

  it("shows the introduction video after setup only when one is configured", () => {
    const deferred = sampleOnboarding("deferred", NOW);
    expect(modalStep(deferred, true)).toBe("done");
    const withVideo = { ...deferred, introVideoUrl: "https://videos.example/intro.mp4" };
    expect(modalStep(withVideo, true)).toBe("intro");
    expect(setupSteps(withVideo)).toEqual(["agreement", "payout", "intro"]);
    expect(setupSteps(deferred)).toEqual(["agreement", "payout"]);
  });
});

describe("agreement fields", () => {
  it("fills the company and signer from the application, and asks only for the address", () => {
    const record = sampleOnboarding("agreement", NOW);
    const answers = record.application.status === "approved" ? record.application.answers : null;
    const values = agreementPrefill(answers);
    expect(values).toMatchObject({
      legalName: "Quayside Studios",
      signerName: "Mira Okafor",
      signerTitle: "Head of partnerships",
    });
    expect(validateAgreement(values)).toEqual({ address: "required", city: "required", postalCode: "required" });
    const complete = { ...values, address: " 1 Harbour Row ", city: "London", postalCode: "E14 5AB" };
    expect(validateAgreement(complete)).toEqual({});
    expect(toAcceptance(complete, "3")).toMatchObject({ version: "3", address: "1 Harbour Row", accepted: true });
  });
});

describe("payout fields", () => {
  it("checks account numbers against the contract", () => {
    const values = {
      holder: "Quayside Studios Ltd",
      taxId: "GB123456789",
      account: "GB29 NWBK 6016 1331 9268 19",
      bankCode: "NWBKGB2L",
    };
    expect(validatePayout(values)).toEqual({});
    expect(validatePayout({ ...values, account: "12", bankCode: "" })).toEqual({
      account: "invalid",
      bankCode: "required",
    });
  });
});
