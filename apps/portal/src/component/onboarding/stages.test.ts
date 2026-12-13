import type { OnboardingResponse } from "@melp/contracts";
import { describe, expect, it } from "vitest";
import { canAct, currentStage, payoutReminder, stagesOf } from "./stages";

const AT = "2026-12-11T09:00:00Z";
const ANSWERS = {
  contact: {
    firstName: "Ana",
    lastName: "Silva",
    workEmail: "ana@example.com",
    phone: "+351 21 000 0000",
    jobTitle: "Partnerships lead",
  },
  company: {
    companyName: "Example Ltd",
    companyWebsite: "https://example.com",
    countryRegion: "europe",
    companyVertical: "it-services",
    companySize: "11-50",
  },
  partnership: { track: "referral", audienceType: null, promotionChannels: null, goals: null },
} as const;
const fresh: OnboardingResponse = {
  tracks: ["referral"],
  application: { status: "not_started" },
  agreement: { status: "locked" },
  payout: { status: "locked" },
  introVideoUrl: null,
  refreshedAt: AT,
};
const approved: OnboardingResponse = {
  ...fresh,
  application: { status: "approved", track: "referral", answers: ANSWERS, decidedAt: AT, reviewer: null },
  agreement: { status: "ready", version: "1", documentUrl: null },
};
const accepted: OnboardingResponse["agreement"] = {
  status: "accepted",
  version: "1",
  documentUrl: null,
  legalName: "Example Ltd",
  address: "1 Road",
  city: "Lisbon",
  postalCode: "1000-001",
  signerName: "Ana Silva",
  signerTitle: "Partnerships lead",
  acceptedAt: AT,
};

const statuses = (data: OnboardingResponse | null) => stagesOf(data).map((s) => s.status);

describe("stagesOf", () => {
  it("starts a new partner on the application with every later gate locked", () => {
    expect(statuses(fresh)).toEqual(["action", "locked", "locked", "locked"]);
  });

  it("without a record, never reports a later gate as done", () => {
    expect(statuses(null)).toEqual(["action", "unknown", "unknown", "unknown"]);
  });

  it("shows the wait for Melp after submission", () => {
    const data: OnboardingResponse = {
      ...fresh,
      application: {
        status: "submitted",
        track: "referral",
        answers: ANSWERS,
        submittedAt: AT,
        reviewer: null,
        expectedBy: null,
      },
    };
    expect(statuses(data).slice(0, 2)).toEqual(["done", "waiting"]);
    expect(currentStage(stagesOf(data))).toBe("approval");
  });

  it("asks for the agreement once approved, then payout details", () => {
    expect(currentStage(stagesOf(approved))).toBe("agreement");
    const payout: OnboardingResponse = { ...approved, agreement: accepted, payout: { status: "not_started" } };
    expect(currentStage(stagesOf(payout))).toBe("payout");
  });

  it("is done once Melp verified the payout details", () => {
    const verified: OnboardingResponse = {
      ...approved,
      agreement: accepted,
      payout: {
        status: "verified",
        holder: "Example Ltd",
        account: "•••• 1234",
        taxId: "•••• 0001",
        bankCode: "EXAMPT01",
        submittedAt: AT,
        verifiedAt: AT,
      },
    };
    expect(statuses(verified).every((s) => s === "done")).toBe(true);
  });

  it("does not know payout progress for a role that does not see it", () => {
    expect(statuses({ ...approved, agreement: accepted, payout: null })[3]).toBe("unknown");
  });
});

describe("payoutReminder", () => {
  it("reminds about details put off or rejected, and nothing else", () => {
    expect(payoutReminder({ ...approved, agreement: accepted, payout: { status: "deferred" } })).toBe("deferred");
    expect(payoutReminder({ ...approved, agreement: accepted, payout: null })).toBeNull();
    expect(payoutReminder(null)).toBeNull();
  });
});

describe("canAct", () => {
  it("lets finance send payout details but not accept the agreement", () => {
    expect(canAct("partner_finance", "payout")).toBe(true);
    expect(canAct("partner_finance", "agreement")).toBe(false);
    expect(canAct("partner_admin", "application")).toBe(true);
  });
});
