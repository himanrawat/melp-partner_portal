import { describe, expect, it } from "vitest";
import { ApplicationAnswersSchema, MaskedValueSchema, OnboardingResponseSchema, SigningSessionSchema } from "./onboarding.js";

describe("MaskedValueSchema", () => {
  it("accepts a mask with at most the last four characters", () => {
    expect(MaskedValueSchema.safeParse("•••• 4821").success).toBe(true);
    expect(MaskedValueSchema.safeParse("****AB12").success).toBe(true);
    expect(MaskedValueSchema.safeParse("••••").success).toBe(true);
  });

  it("refuses an unmasked or barely masked identifier", () => {
    expect(MaskedValueSchema.safeParse("12345678").success).toBe(false);
    expect(MaskedValueSchema.safeParse("•• 123456").success).toBe(false);
    expect(MaskedValueSchema.safeParse("GB29 NWBK 6016 1331 9268 19").success).toBe(false);
  });
});

describe("OnboardingResponseSchema", () => {
  const base = {
    tracks: ["referral"],
    application: { status: "not_started" },
    agreement: { status: "locked" },
    tax: { status: "locked" },
    bank: { status: "locked" },
    training: { status: "locked" },
    refreshedAt: "2026-12-11T09:00:00Z",
  };

  it("accepts a new partner with nothing started", () => {
    expect(OnboardingResponseSchema.safeParse(base).success).toBe(true);
  });

  it("refuses a bank status carrying a full account number", () => {
    const bank = { status: "verified", holder: "Example Ltd", masked: "40308669", verifiedAt: "2026-12-11T09:00:00Z" };
    expect(OnboardingResponseSchema.safeParse({ ...base, bank }).success).toBe(false);
  });

  it("refuses a tax or bank status with an extra field instead of dropping it", () => {
    const bank = { status: "verified", holder: "Example Ltd", masked: "•••• 4821", account: "40308669", verifiedAt: "2026-12-11T09:00:00Z" };
    const tax = { status: "not_started", forms: ["w9"], taxId: "123456789" };
    expect(OnboardingResponseSchema.safeParse({ ...base, bank }).success).toBe(false);
    expect(OnboardingResponseSchema.safeParse({ ...base, tax }).success).toBe(false);
  });

  it("requires at least one open track", () => {
    expect(OnboardingResponseSchema.safeParse({ ...base, tracks: [] }).success).toBe(false);
  });
});

describe("SigningSessionSchema", () => {
  it("accepts only an HTTPS signing page", () => {
    expect(SigningSessionSchema.safeParse({ url: "https://sign.example/session" }).success).toBe(true);
    expect(SigningSessionSchema.safeParse({ url: "http://sign.example/session" }).success).toBe(false);
    expect(SigningSessionSchema.safeParse({ url: "javascript:alert(1)" }).success).toBe(false);
  });
});

describe("ApplicationAnswersSchema", () => {
  const answers = {
    contact: { firstName: "Ana", lastName: "Silva", workEmail: "ana@example.com", phone: "+1 415 555 0100", jobTitle: "Partnerships lead", department: "partnerships" },
    company: { companyName: "Example Ltd", companyWebsite: "https://example.com", address: "1 Example Street", city: "Lisbon", postalCode: "1000-001", countryRegion: "europe", companyVertical: "it-services", companySize: "11-50" },
    partnership: { track: "referral", audienceType: null, promotionChannels: null, goals: "Refer our customers." },
  };

  it("accepts the existing form's four steps of answers", () => {
    expect(ApplicationAnswersSchema.safeParse(answers).success).toBe(true);
  });

  it("refuses blank required answers", () => {
    const blank = { ...answers, contact: { ...answers.contact, firstName: "  " } };
    expect(ApplicationAnswersSchema.safeParse(blank).success).toBe(false);
  });

  it("requires an international phone number with a plausible digit count", () => {
    const withPhone = (phone: string) => ({ ...answers, contact: { ...answers.contact, phone } });
    expect(ApplicationAnswersSchema.safeParse(withPhone("+44 20 7946 0000")).success).toBe(true);
    for (const phone of ["......", "123456", "4155550100", "+1 23", "+1234567890123456"]) {
      expect(ApplicationAnswersSchema.safeParse(withPhone(phone)).success).toBe(false);
    }
  });

  it("accepts only a web address as the company website", () => {
    const withSite = (companyWebsite: string) => ({ ...answers, company: { ...answers.company, companyWebsite } });
    expect(ApplicationAnswersSchema.safeParse(withSite("mailto:a@example.com")).success).toBe(false);
    expect(ApplicationAnswersSchema.safeParse(withSite("http://example.com")).success).toBe(false);
  });

  it("requires audience and promotion channels of affiliates only", () => {
    const withPartnership = (partnership: object) => ({ ...answers, partnership: { ...answers.partnership, ...partnership } });
    expect(ApplicationAnswersSchema.safeParse(withPartnership({ track: "affiliate" })).success).toBe(false);
    expect(ApplicationAnswersSchema.safeParse(withPartnership({ track: "affiliate", audienceType: "smb", promotionChannels: "newsletter" })).success).toBe(true);
    expect(ApplicationAnswersSchema.safeParse(withPartnership({ audienceType: "smb" })).success).toBe(false);
  });
});
