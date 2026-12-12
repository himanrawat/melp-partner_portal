import type { ApplicationDraft, OnboardingResponse } from "@melp/contracts/draft";

/*
 * DEVELOPMENT FIXTURES — never imported by production code. Only the
 * onboarding dev preview (loaded when NODE_ENV is not "production") uses
 * them, and it marks its markup with DEV_FIXTURE_MARKER, which the CI build
 * check looks for. Companies, people, versions and masked numbers are
 * fictional (PRODUCT.md §Evidence on Hand); no business figure appears.
 */

const DAY = 86_400_000;

export type SampleId =
  | "new" | "apply" | "changes" | "review" | "rejected" | "sign" | "sent" | "verify" | "training" | "done";

/** Partial answers from someone who stopped after the Contact step. */
const draft: ApplicationDraft = {
  contact: { firstName: "Mira", lastName: "Okafor", workEmail: "mira@quayside.example", phone: "+44 20 7946 0000", jobTitle: "Head of partnerships", department: "partnerships" },
  company: { companyName: "Quayside Studios", companyWebsite: "https://quayside.example" },
};

/** One onboarding record per preview state, dated relative to `now`. */
export function sampleOnboarding(id: SampleId, now: Date): OnboardingResponse {
  const at = (days: number) => new Date(now.getTime() + days * DAY).toISOString();
  const base: OnboardingResponse = {
    tracks: ["affiliate", "referral", "reseller", "services_partner"],
    application: { status: "not_started" },
    agreement: { status: "locked" },
    tax: { status: "locked" },
    bank: { status: "locked" },
    training: { status: "locked" },
    refreshedAt: new Date(now.getTime() - 3 * 60_000).toISOString(),
  };
  const approved = { status: "approved", track: "referral", decidedAt: at(-6), reviewer: "Arjun Mehta" } as const;
  const signed = { status: "signed", version: "Referral 2026.2 (sample)", signedAt: at(-4), signer: "Mira Okafor" } as const;

  switch (id) {
    case "new":
      return base;
    case "apply":
      return { ...base, application: { status: "draft", draft, savedAt: at(-1) } };
    case "changes":
      return {
        ...base,
        application: {
          status: "changes_requested", draft: { ...draft, partnership: { track: "referral", goals: "Introduce Melp App to our clients." } },
          note: "Please add your company's full address and say which clients you expect to refer.", reviewer: "Arjun Mehta", requestedAt: at(-1),
        },
      };
    case "review":
      return { ...base, application: { status: "submitted", track: "referral", submittedAt: at(-1), reviewer: "Arjun Mehta", expectedBy: at(1) } };
    case "rejected":
      return { ...base, application: { status: "rejected", track: "reseller", decidedAt: at(-2), reason: "The reseller pilot is full. You can apply for the referral track instead." } };
    case "sign":
      return { ...base, application: approved, agreement: { status: "ready", version: "Referral 2026.2 (sample)" } };
    case "sent":
      return { ...base, application: approved, agreement: { status: "sent", version: "Referral 2026.2 (sample)", sentAt: at(0) } };
    case "verify":
      return {
        ...base, application: approved, agreement: signed,
        tax: { status: "not_started", forms: ["w8ben_e", "w9"] },
        bank: { status: "rejected", holder: "Quayside Studios Ltd", masked: "•••• 0193", reason: "The account holder name does not match the company name.", rejectedAt: at(-1) },
      };
    case "training":
      return {
        ...base, application: approved, agreement: signed,
        tax: { status: "verified", form: "w8ben_e", masked: "•••• 4821", verifiedAt: at(-2) },
        bank: { status: "in_review", holder: "Quayside Studios Ltd", masked: "•••• 7710", submittedAt: at(-1) },
        training: { status: "assigned", completed: 1, required: 3 },
      };
    case "done":
      return {
        ...base, application: approved, agreement: signed,
        tax: { status: "verified", form: "w8ben_e", masked: "•••• 4821", verifiedAt: at(-3) },
        bank: { status: "verified", holder: "Quayside Studios Ltd", masked: "•••• 7710", verifiedAt: at(-2) },
        training: { status: "complete", completedAt: at(-1) },
      };
  }
}
