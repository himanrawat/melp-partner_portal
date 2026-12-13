import type { ApplicationAnswers, ApplicationDraft, OnboardingResponse } from "@melp/contracts";

/*
 * DEVELOPMENT FIXTURES — never imported by production code. Only the dev
 * previews (loaded when NODE_ENV is not "production") use them, and they mark
 * their markup with DEV_FIXTURE_MARKER, which the CI build check looks for.
 * Companies, people, versions and masked numbers are fictional
 * (PRODUCT.md §Evidence on Hand); no business figure appears.
 */

const DAY = 86_400_000;

/** The fictional applicant of these fixtures. */
export const SAMPLE_PERSON = { name: "Mira Okafor", email: "mira@quayside.example" } as const;

export type SampleId = "new" | "apply" | "review" | "agreement" | "payout" | "deferred" | "rejected" | "done";

/** What the API prefills from sign-up, as a new application's draft. */
export const SIGN_UP_DRAFT: ApplicationDraft = {
  contact: { firstName: "Mira", lastName: "Okafor", workEmail: SAMPLE_PERSON.email },
  company: { companyName: "Quayside Studios", companyWebsite: "https://quayside.example" },
};

/** Someone who stopped after the first screen. */
const draft: ApplicationDraft = {
  contact: { ...SIGN_UP_DRAFT.contact, phone: "+44 20 7946 0000", jobTitle: "Head of partnerships" },
  company: {
    ...SIGN_UP_DRAFT.company,
    countryRegion: "united-kingdom",
    companyVertical: "it-services",
    companySize: "11-50",
  },
};

const answers: ApplicationAnswers = {
  contact: {
    firstName: "Mira",
    lastName: "Okafor",
    workEmail: SAMPLE_PERSON.email,
    phone: "+44 20 7946 0000",
    jobTitle: "Head of partnerships",
  },
  company: {
    companyName: "Quayside Studios",
    companyWebsite: "https://quayside.example",
    countryRegion: "united-kingdom",
    companyVertical: "it-services",
    companySize: "11-50",
  },
  partnership: {
    track: "referral",
    audienceType: null,
    promotionChannels: null,
    goals: "Introduce Melp App to our clients.",
  },
};

/** One onboarding record per preview state, dated relative to `now`. */
export function sampleOnboarding(id: SampleId, now: Date): OnboardingResponse {
  const at = (days: number) => new Date(now.getTime() + days * DAY).toISOString();
  const base: OnboardingResponse = {
    tracks: ["affiliate", "referral", "reseller", "services_partner"],
    application: { status: "not_started" },
    agreement: { status: "locked" },
    payout: { status: "locked" },
    introVideoUrl: null,
    refreshedAt: new Date(now.getTime() - 3 * 60_000).toISOString(),
  };
  const approved = {
    ...base,
    application: { status: "approved", track: "referral", answers, decidedAt: at(-6), reviewer: null },
  } as const;
  const accepted = {
    status: "accepted",
    version: "2026.2 (sample)",
    documentUrl: null,
    legalName: "Quayside Studios Ltd",
    address: "1 Harbour Row",
    city: "London",
    postalCode: "E14 5AB",
    signerName: "Mira Okafor",
    signerTitle: "Head of partnerships",
    acceptedAt: at(-4),
  } as const;
  const sent = {
    holder: "Quayside Studios Ltd",
    account: "•••• 7710",
    taxId: "•••• 4821",
    bankCode: "QUAYGB2L",
    submittedAt: at(-2),
  } as const;

  switch (id) {
    case "new":
      return { ...base, application: { status: "draft", draft: SIGN_UP_DRAFT, savedAt: at(0) } };
    case "apply":
      return { ...base, application: { status: "draft", draft, savedAt: at(-1) } };
    case "review":
      return {
        ...base,
        application: {
          status: "submitted",
          track: "referral",
          answers,
          submittedAt: at(-1),
          reviewer: null,
          expectedBy: null,
        },
      };
    case "agreement":
      return { ...approved, agreement: { status: "ready", version: "2026.2 (sample)", documentUrl: null } };
    case "payout":
      return { ...approved, agreement: accepted, payout: { status: "not_started" } };
    case "deferred":
      return { ...approved, agreement: accepted, payout: { status: "deferred" } };
    case "rejected":
      return {
        ...approved,
        agreement: accepted,
        payout: {
          status: "rejected",
          ...sent,
          reason: "The account holder name does not match the company name.",
          rejectedAt: at(-1),
        },
      };
    case "done":
      return { ...approved, agreement: accepted, payout: { status: "verified", ...sent, verifiedAt: at(-1) } };
  }
}
