import { z } from "zod";

/*
 * Apply and onboard (ADR 0011, ADR 0013). For the admin of the person's own
 * organization, pending or approved, and (payout details) its finance members:
 *   GET  /onboarding                      → OnboardingResponse
 *   PUT  /onboarding/application          ApplicationDraft     → OnboardingResponse (saves progress)
 *   POST /onboarding/application/submit   ApplicationAnswers   → OnboardingResponse
 *   POST /onboarding/agreement            AgreementAcceptance  → OnboardingResponse (after Melp approves)
 *   PUT  /onboarding/payout               PayoutDetails        → OnboardingResponse
 *   POST /onboarding/payout/later         {}                   → OnboardingResponse ("Add later")
 *
 * Text is never sent: statuses and option identifiers are words the portal
 * translates. Tax and account numbers travel only in submissions; responses
 * carry masked values (MaskedValueSchema), never the full number.
 */

const Timestamp = z.iso.datetime({ offset: true });

/** Melp's eight public partner tracks (docs/PRODUCT.md, four motions). Which are open comes from the API. */
export const PartnerTrackSchema = z.enum([
  "affiliate",
  "referral",
  "reseller",
  "distributor",
  "service_provider",
  "services_partner",
  "technology_alliance",
  "platform_developer",
]);
export type PartnerTrack = z.infer<typeof PartnerTrackSchema>;

/*
 * Option identifiers of the existing melp.us/partners/apply form, kept so
 * applications started there and here share one vocabulary.
 */
export const CountryRegionSchema = z.enum([
  "india",
  "united-states",
  "canada",
  "united-kingdom",
  "europe",
  "middle-east-africa",
  "asia-pacific",
  "latin-america",
  "other",
]);
export const CompanyVerticalSchema = z.enum([
  "technology",
  "telecom",
  "it-services",
  "consulting",
  "education",
  "healthcare",
  "financial-services",
  "manufacturing",
  "government",
  "other",
]);
export const CompanySizeSchema = z.enum(["1-10", "11-50", "51-200", "201-500", "501-1000", "1001-5000", "5001+"]);
export const AudienceTypeSchema = z.enum(["smb", "enterprise", "it-leaders", "founders", "creators", "other"]);
export const PromotionChannelSchema = z.enum([
  "website",
  "newsletter",
  "social",
  "community",
  "paid-campaigns",
  "events",
  "other",
]);

/**
 * Longest answer kept: room for the free-text goals, while a draft or an
 * answer can never grow without bound in storage.
 */
export const ANSWER_MAX = 2000;

const Text = z.string().trim().min(1).max(ANSWER_MAX);

/** Digits in an international number, country code included: E.164 caps it at 15; 7 is the shortest in use. */
const PHONE_DIGITS = { min: 7, max: 15 } as const;

/** Step 1: the person. Name, email and company come prefilled from sign-up (ADR 0013). */
export const ContactAnswersSchema = z.object({
  firstName: Text,
  lastName: Text,
  workEmail: z.email(),
  /** International format: "+", country code and number (ITU-T E.164 allows at most 15 digits). */
  phone: z
    .string()
    .trim()
    .regex(/^\+\d[\d\s().-]*$/)
    .refine((value) => {
      const digits = value.replaceAll(/\D/g, "").length;
      return digits >= PHONE_DIGITS.min && digits <= PHONE_DIGITS.max;
    }),
  jobTitle: Text,
});

/** Step 1, continued: the company. Its registered address is asked with the agreement (ADR 0013). */
export const CompanyAnswersSchema = z.object({
  companyName: Text,
  companyWebsite: z.url({ protocol: /^https$/ }),
  countryRegion: CountryRegionSchema,
  companyVertical: CompanyVerticalSchema,
  companySize: CompanySizeSchema,
});

/** Step 2. Audience and promotion channels are asked of affiliates only, as on melp.us; goals are optional. */
export const PartnershipAnswersSchema = z
  .object({
    track: PartnerTrackSchema,
    audienceType: AudienceTypeSchema.nullable(),
    promotionChannels: PromotionChannelSchema.nullable(),
    goals: Text.nullable(),
  })
  .superRefine((answers, ctx) => {
    // Affiliates answer both; every other track answers neither.
    const affiliate = answers.track === "affiliate";
    for (const key of ["audienceType", "promotionChannels"] as const) {
      if (affiliate === (answers[key] !== null)) continue;
      ctx.addIssue({
        code: "custom",
        path: [key],
        message: affiliate ? "Required for affiliates" : "Asked of affiliates only",
      });
    }
  });

export const ApplicationAnswersSchema = z.object({
  contact: ContactAnswersSchema,
  company: CompanyAnswersSchema,
  partnership: PartnershipAnswersSchema,
});
export type ApplicationAnswers = z.infer<typeof ApplicationAnswersSchema>;

/** One step of saved progress: only that step's own fields, each any text up to the answer limit. */
function draftOf(fields: readonly string[]) {
  return z.strictObject(Object.fromEntries(fields.map((key) => [key, z.string().max(ANSWER_MAX).optional()])));
}

/**
 * Saved progress: any subset of the answers, not yet validated beyond type
 * and length. Unknown fields are refused, so a draft stores only the form.
 */
export const ApplicationDraftSchema = z.object({
  contact: draftOf(ContactAnswersSchema.keyof().options).optional(),
  company: draftOf(CompanyAnswersSchema.keyof().options).optional(),
  partnership: draftOf(PartnershipAnswersSchema.keyof().options).optional(),
});
export type ApplicationDraft = z.infer<typeof ApplicationDraftSchema>;

/** A Melp reviewer, named when one is assigned. */
const Reviewer = z.string().min(1).nullable();

export const ApplicationStateSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("not_started") }),
  z.object({ status: z.literal("draft"), draft: ApplicationDraftSchema, savedAt: Timestamp }),
  z.object({
    status: z.literal("submitted"),
    track: PartnerTrackSchema,
    answers: ApplicationAnswersSchema,
    submittedAt: Timestamp,
    reviewer: Reviewer,
    expectedBy: Timestamp.nullable(),
  }),
  /** Melp asked for changes: the partner edits the saved answers and submits again. */
  z.object({
    status: z.literal("changes_requested"),
    draft: ApplicationDraftSchema,
    note: z.string().min(1),
    reviewer: Reviewer,
    requestedAt: Timestamp,
  }),
  z.object({
    status: z.literal("approved"),
    track: PartnerTrackSchema,
    answers: ApplicationAnswersSchema,
    decidedAt: Timestamp,
    reviewer: Reviewer,
  }),
  z.object({
    status: z.literal("rejected"),
    track: PartnerTrackSchema,
    decidedAt: Timestamp,
    reason: z.string().min(1).nullable(),
  }),
]);
export type ApplicationState = z.infer<typeof ApplicationStateSchema>;

/** The agreement document, when configured (PARTNER_AGREEMENT_URL); HTTPS only. */
const DocumentUrl = z.url({ protocol: /^https$/ }).nullable();

/** What the admin gives when accepting the agreement (ADR 0013); prefilled from the application. */
export const AgreementAcceptanceSchema = z.object({
  /** The version the admin was shown; refused if Melp has published another since. */
  version: z.string().min(1).max(100),
  legalName: Text,
  address: Text,
  city: Text,
  postalCode: Text,
  signerName: Text,
  signerTitle: Text,
  accepted: z.literal(true),
});
export type AgreementAcceptance = z.infer<typeof AgreementAcceptanceSchema>;

export const AgreementStateSchema = z.discriminatedUnion("status", [
  /** Opens once Melp approves the application. */
  z.object({ status: z.literal("locked") }),
  z.object({ status: z.literal("ready"), version: z.string().min(1), documentUrl: DocumentUrl }),
  AgreementAcceptanceSchema.omit({ accepted: true }).extend({
    status: z.literal("accepted"),
    documentUrl: DocumentUrl,
    acceptedAt: Timestamp,
  }),
]);
export type AgreementState = z.infer<typeof AgreementStateSchema>;

/**
 * A masked identifier: mask characters, then at most the last four
 * characters, e.g. "•••• 4821". Anything longer is refused, so a full
 * account or tax number can never be shown by the portal.
 */
export const MaskedValueSchema = z.string().regex(/^[•*]{2,}\s?[0-9A-Za-z]{0,4}$/);

/** Longest IBAN (ISO 13616) and the shortest account number accepted, after spaces and hyphens are removed. */
const ACCOUNT_CHARS = { min: 4, max: 34 } as const;
const Account = z
  .string()
  .trim()
  .refine((value) => {
    const compact = value.replaceAll(/[\s-]/g, "");
    return /^[A-Za-z0-9]+$/.test(compact) && compact.length >= ACCOUNT_CHARS.min && compact.length <= ACCOUNT_CHARS.max;
  });

/** PUT /onboarding/payout: where Melp pays the partner. Melp verifies it. */
export const PayoutDetailsSchema = z.object({
  /** VAT, GST, EIN or other tax registration number. */
  taxId: z.string().trim().min(2).max(50),
  holder: Text,
  /** IBAN or account number. */
  account: Account,
  /** SWIFT/BIC or local routing code (sort code, IFSC, ABA). */
  bankCode: z.string().trim().min(2).max(34),
});
export type PayoutDetails = z.infer<typeof PayoutDetailsSchema>;

/*
 * Payout states are strict: an unexpected field (such as a full account
 * number) fails validation instead of being silently dropped, so a response
 * that would send one to the browser is caught.
 */
const sentDetails = {
  holder: z.string().min(1),
  account: MaskedValueSchema,
  taxId: MaskedValueSchema,
  bankCode: z.string().min(1),
  submittedAt: Timestamp,
};

export const PayoutStateSchema = z.discriminatedUnion("status", [
  /** Opens once the agreement is accepted. */
  z.strictObject({ status: z.literal("locked") }),
  z.strictObject({ status: z.literal("not_started") }),
  /** "Add later" during onboarding: the workspace opens; payouts wait for details. */
  z.strictObject({ status: z.literal("deferred") }),
  z.strictObject({ status: z.literal("in_review"), ...sentDetails }),
  z.strictObject({ status: z.literal("verified"), ...sentDetails, verifiedAt: Timestamp }),
  z.strictObject({ status: z.literal("rejected"), ...sentDetails, reason: z.string().min(1), rejectedAt: Timestamp }),
]);
export type PayoutState = z.infer<typeof PayoutStateSchema>;

/** GET /onboarding */
export const OnboardingResponseSchema = z.object({
  /** Tracks this program currently accepts applications for. */
  tracks: z.array(PartnerTrackSchema).min(1),
  application: ApplicationStateSchema,
  agreement: AgreementStateSchema,
  /** Null for roles that don't see payout details (only admins and finance do). */
  payout: PayoutStateSchema.nullable(),
  /** A short introduction to Melp shown after onboarding (ONBOARDING_INTRO_VIDEO_URL); null when none is set. */
  introVideoUrl: z.url({ protocol: /^https$/ }).nullable(),
  refreshedAt: Timestamp,
});
export type OnboardingResponse = z.infer<typeof OnboardingResponseSchema>;
