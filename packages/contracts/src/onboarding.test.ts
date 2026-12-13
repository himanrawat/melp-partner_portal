import { describe, expect, it } from "vitest";
import {
  AgreementAcceptanceSchema,
  ANSWER_MAX,
  ApplicationAnswersSchema,
  ApplicationDraftSchema,
  MaskedValueSchema,
  OnboardingResponseSchema,
  PayoutDetailsSchema,
} from "./onboarding.js";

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
    payout: { status: "locked" },
    introVideoUrl: null,
    refreshedAt: "2026-12-11T09:00:00Z",
  };
  const sent = {
    holder: "Example Ltd",
    account: "•••• 4821",
    taxId: "•••• 0042",
    bankCode: "NWBKGB2L",
    submittedAt: "2026-12-11T09:00:00Z",
  };

  it("accepts a new partner with nothing started", () => {
    expect(OnboardingResponseSchema.safeParse(base).success).toBe(true);
  });

  it("refuses payout details carrying a full account number", () => {
    expect(OnboardingResponseSchema.safeParse({ ...base, payout: { status: "in_review", ...sent } }).success).toBe(
      true,
    );
    expect(
      OnboardingResponseSchema.safeParse({ ...base, payout: { status: "in_review", ...sent, account: "40308669" } })
        .success,
    ).toBe(false);
  });

  it("refuses payout details with an extra field instead of dropping it", () => {
    const payout = { status: "verified", ...sent, iban: "GB29NWBK60161331926819", verifiedAt: "2026-12-11T09:00:00Z" };
    expect(OnboardingResponseSchema.safeParse({ ...base, payout }).success).toBe(false);
  });

  it("accepts only an HTTPS agreement document and intro video", () => {
    const agreement = (documentUrl: string | null) => ({
      ...base,
      agreement: { status: "ready", version: "2026-12", documentUrl },
    });
    expect(OnboardingResponseSchema.safeParse(agreement("https://melp.example/agreement.pdf")).success).toBe(true);
    expect(OnboardingResponseSchema.safeParse(agreement("javascript:alert(1)")).success).toBe(false);
    expect(OnboardingResponseSchema.safeParse({ ...base, introVideoUrl: "http://video.example" }).success).toBe(false);
  });

  it("requires at least one open track", () => {
    expect(OnboardingResponseSchema.safeParse({ ...base, tracks: [] }).success).toBe(false);
  });
});

describe("PayoutDetailsSchema", () => {
  const details = {
    taxId: "GB123456789",
    holder: "Example Ltd",
    account: "GB29 NWBK 6016 1331 9268 19",
    bankCode: "NWBKGB2L",
  };

  it("accepts an IBAN or account number with spaces or hyphens", () => {
    expect(PayoutDetailsSchema.safeParse(details).success).toBe(true);
    expect(PayoutDetailsSchema.safeParse({ ...details, account: "4030-8669" }).success).toBe(true);
  });

  it("refuses an account number that is too short, too long or has other characters", () => {
    for (const account of ["12", "x".repeat(35), "1234/5678"])
      expect(PayoutDetailsSchema.safeParse({ ...details, account }).success).toBe(false);
  });
});

describe("AgreementAcceptanceSchema", () => {
  it("requires the box to be ticked", () => {
    const acceptance = {
      version: "2026-12",
      legalName: "Example Ltd",
      address: "1 High St",
      city: "London",
      postalCode: "N1 1AA",
      signerName: "Ana Silva",
      signerTitle: "CEO",
    };
    expect(AgreementAcceptanceSchema.safeParse({ ...acceptance, accepted: true }).success).toBe(true);
    expect(AgreementAcceptanceSchema.safeParse({ ...acceptance, accepted: false }).success).toBe(false);
  });
});

describe("ApplicationAnswersSchema", () => {
  const answers = {
    contact: {
      firstName: "Ana",
      lastName: "Silva",
      workEmail: "ana@example.com",
      phone: "+1 415 555 0100",
      jobTitle: "Partnerships lead",
    },
    company: {
      companyName: "Example Ltd",
      companyWebsite: "https://example.com",
      countryRegion: "europe",
      companyVertical: "it-services",
      companySize: "11-50",
    },
    partnership: { track: "referral", audienceType: null, promotionChannels: null, goals: "Refer our customers." },
  };

  it("accepts the two screens of answers, with or without goals", () => {
    expect(ApplicationAnswersSchema.safeParse(answers).success).toBe(true);
    expect(
      ApplicationAnswersSchema.safeParse({ ...answers, partnership: { ...answers.partnership, goals: null } }).success,
    ).toBe(true);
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
    const withPartnership = (partnership: object) => ({
      ...answers,
      partnership: { ...answers.partnership, ...partnership },
    });
    expect(ApplicationAnswersSchema.safeParse(withPartnership({ track: "affiliate" })).success).toBe(false);
    expect(
      ApplicationAnswersSchema.safeParse(
        withPartnership({ track: "affiliate", audienceType: "smb", promotionChannels: "newsletter" }),
      ).success,
    ).toBe(true);
    expect(ApplicationAnswersSchema.safeParse(withPartnership({ audienceType: "smb" })).success).toBe(false);
  });
});

describe("ApplicationDraftSchema", () => {
  it("keeps any subset of the form's own fields", () => {
    expect(ApplicationDraftSchema.safeParse({}).success).toBe(true);
    expect(
      ApplicationDraftSchema.safeParse({
        contact: { firstName: "", workEmail: "not yet an email" },
        partnership: { track: "referral" },
      }).success,
    ).toBe(true);
  });

  it("refuses fields the form does not have, and over-long text", () => {
    expect(ApplicationDraftSchema.safeParse({ contact: { favouriteColour: "red" } }).success).toBe(false);
    expect(ApplicationDraftSchema.safeParse({ company: { companyName: "x".repeat(ANSWER_MAX + 1) } }).success).toBe(
      false,
    );
    expect(ApplicationDraftSchema.safeParse({ company: { address: "1 High St" } }).success).toBe(false);
  });
});
