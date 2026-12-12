import type { OnboardingResponse } from "@melp/contracts/draft";
import { describe, expect, it } from "vitest";
import { canAct, currentStage, onboardingDone, stagesOf } from "./stages";

const AT = "2026-12-11T09:00:00Z";
const fresh: OnboardingResponse = {
  tracks: ["referral"],
  application: { status: "not_started" },
  agreement: { status: "locked" },
  tax: { status: "locked" },
  bank: { status: "locked" },
  training: { status: "locked" },
  refreshedAt: AT,
};

const statuses = (data: OnboardingResponse | null) => stagesOf(data).map((s) => s.status);

describe("stagesOf", () => {
  it("starts a new partner on the application with every later gate locked", () => {
    expect(statuses(fresh)).toEqual(["action", "locked", "locked", "locked", "locked"]);
  });

  it("without an onboarding source, never reports a later gate as done", () => {
    expect(statuses(null)).toEqual(["action", "unknown", "unknown", "unknown", "unknown"]);
  });

  it("shows the approval wait after submission", () => {
    const data: OnboardingResponse = { ...fresh, application: { status: "submitted", track: "referral", submittedAt: AT, reviewer: null, expectedBy: null } };
    expect(statuses(data).slice(0, 2)).toEqual(["done", "waiting"]);
    expect(currentStage(stagesOf(data))).toBe("approval");
  });

  it("returns a changes request to the partner's application", () => {
    const data: OnboardingResponse = { ...fresh, application: { status: "changes_requested", draft: {}, note: "Add your website.", reviewer: null, requestedAt: AT } };
    expect(currentStage(stagesOf(data))).toBe("application");
  });

  it("blocks approval when the application is rejected", () => {
    const data: OnboardingResponse = { ...fresh, application: { status: "rejected", track: "referral", decidedAt: AT, reason: null } };
    expect(statuses(data)[1]).toBe("blocked");
  });

  it("needs the partner while either tax or bank still needs details", () => {
    const base: OnboardingResponse = {
      ...fresh,
      application: { status: "approved", track: "referral", decidedAt: AT, reviewer: null },
      agreement: { status: "signed", version: "2026.1", signedAt: AT, signer: "A. Partner" },
    };
    const taxInReview = { status: "in_review", form: "w8ben_e", masked: "•••• 4821", submittedAt: AT } as const;
    expect(statuses({ ...base, tax: taxInReview, bank: { status: "not_started" } })[3]).toBe("action");
    expect(statuses({ ...base, tax: taxInReview, bank: { status: "in_review", holder: "Example Ltd", masked: "•••• 1234", submittedAt: AT } })[3]).toBe("waiting");
  });

  it("reports training as unknown until enablement supplies it", () => {
    expect(statuses({ ...fresh, training: { status: "unavailable" } })[4]).toBe("unknown");
  });

  it("points at the last gate once everything is done", () => {
    const done: OnboardingResponse = {
      ...fresh,
      application: { status: "approved", track: "referral", decidedAt: AT, reviewer: null },
      agreement: { status: "signed", version: "2026.1", signedAt: AT, signer: "A. Partner" },
      tax: { status: "verified", form: "w8ben_e", masked: "•••• 4821", verifiedAt: AT },
      bank: { status: "verified", holder: "Example Ltd", masked: "•••• 1234", verifiedAt: AT },
      training: { status: "complete", completedAt: AT },
    };
    expect(statuses(done).every((s) => s === "done")).toBe(true);
    expect(currentStage(stagesOf(done))).toBe("training");
    expect(onboardingDone(done)).toBe(true);
  });

  it("is never done without a source or while a gate is open, so Home keeps showing setup", () => {
    expect(onboardingDone(null)).toBe(false);
    expect(onboardingDone(fresh)).toBe(false);
  });
});

describe("canAct", () => {
  it("lets finance give tax and bank details but not sign", () => {
    expect(canAct("partner_finance", "verification")).toBe(true);
    expect(canAct("partner_finance", "agreement")).toBe(false);
    expect(canAct("partner_admin", "application")).toBe(true);
  });
});
