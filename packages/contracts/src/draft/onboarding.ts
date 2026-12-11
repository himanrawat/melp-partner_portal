import { z } from "zod";

/*
 * DRAFT — Apply and onboard (docs/PHASES.md, Module map row 2; API rows
 * "applications, agreements, verifications"; built in B-2). The UI track
 * (UI-2) builds against these shapes with fixtures. Not part of the published
 * OpenAPI document: B-2 promotes them once the real endpoints pass their
 * empty, denied and error cases.
 *
 * Endpoints the portal expects (all scoped to the active organization):
 *   GET  /onboarding                        → OnboardingResponse
 *   PUT  /onboarding/application            ApplicationDraft    → OnboardingResponse (saves progress)
 *   POST /onboarding/application/submit     ApplicationAnswers  → OnboardingResponse
 *   POST /onboarding/agreement/signing      {}                  → SigningSession (provider-hosted e-signature)
 *   PUT  /onboarding/verification/tax       TaxSubmission       → OnboardingResponse
 *   PUT  /onboarding/verification/bank      BankSubmission      → OnboardingResponse
 *
 * Text is never sent: statuses and option identifiers are words the portal
 * translates. Tax and bank identifiers travel only in submissions; responses
 * carry masked values (MaskedValueSchema), never the full number.
 */

const Timestamp = z.iso.datetime({ offset: true });

/** Melp's eight public partner tracks (docs/PRODUCT.md, four motions). Which are open comes from the API. */
export const PartnerTrackSchema = z.enum([
  "affiliate", "referral",
  "reseller", "distributor", "service_provider",
  "services_partner",
  "technology_alliance", "platform_developer",
]);
export type PartnerTrack = z.infer<typeof PartnerTrackSchema>;

/*
 * Option identifiers of the existing melp.us/partners/apply form, kept so
 * applications started there and here share one vocabulary.
 */
export const DepartmentSchema = z.enum([
  "business-development", "sales", "marketing", "partnerships", "product",
  "technology", "operations", "leadership", "other",
]);
export const CountryRegionSchema = z.enum([
  "india", "united-states", "canada", "united-kingdom", "europe",
  "middle-east-africa", "asia-pacific", "latin-america", "other",
]);
export const CompanyVerticalSchema = z.enum([
  "technology", "telecom", "it-services", "consulting", "education",
  "healthcare", "financial-services", "manufacturing", "government", "other",
]);
export const CompanySizeSchema = z.enum(["1-10", "11-50", "51-200", "201-500", "501-1000", "1001-5000", "5001+"]);
export const AudienceTypeSchema = z.enum(["smb", "enterprise", "it-leaders", "founders", "creators", "other"]);
export const PromotionChannelSchema = z.enum(["website", "newsletter", "social", "community", "paid-campaigns", "events", "other"]);

const Text = z.string().trim().min(1);

/** Digits in an international number, country code included: E.164 caps it at 15; 7 is the shortest in use. */
const PHONE_DIGITS = { min: 7, max: 15 } as const;

/** Step 1 of the existing form. */
export const ContactAnswersSchema = z.object({
  firstName: Text,
  lastName: Text,
  workEmail: z.email(),
  /** International format: "+", country code and number (ITU-T E.164 allows at most 15 digits). */
  phone: z.string().trim().regex(/^\+\d[\d\s().-]*$/).refine((value) => {
    const digits = value.replaceAll(/\D/g, "").length;
    return digits >= PHONE_DIGITS.min && digits <= PHONE_DIGITS.max;
  }),
  jobTitle: Text,
  department: DepartmentSchema,
});

/** Step 2. */
export const CompanyAnswersSchema = z.object({
  companyName: Text,
  companyWebsite: z.url({ protocol: /^https$/ }),
  address: Text,
  city: Text,
  postalCode: Text,
  countryRegion: CountryRegionSchema,
  companyVertical: CompanyVerticalSchema,
  companySize: CompanySizeSchema,
});

/** Step 3. Audience and promotion channels are asked of affiliates only, as on melp.us. */
export const PartnershipAnswersSchema = z.object({
  track: PartnerTrackSchema,
  audienceType: AudienceTypeSchema.nullable(),
  promotionChannels: PromotionChannelSchema.nullable(),
  goals: Text,
}).superRefine((answers, ctx) => {
  // Affiliates answer both; every other track answers neither.
  const affiliate = answers.track === "affiliate";
  for (const key of ["audienceType", "promotionChannels"] as const) {
    if (affiliate === (answers[key] !== null)) continue;
    ctx.addIssue({ code: "custom", path: [key], message: affiliate ? "Required for affiliates" : "Asked of affiliates only" });
  }
});

export const ApplicationAnswersSchema = z.object({
  contact: ContactAnswersSchema,
  company: CompanyAnswersSchema,
  partnership: PartnershipAnswersSchema,
});
export type ApplicationAnswers = z.infer<typeof ApplicationAnswersSchema>;

/** Saved progress: any subset of the answers, unvalidated beyond type. */
export const ApplicationDraftSchema = z.object({
  contact: z.record(z.string(), z.string()).optional(),
  company: z.record(z.string(), z.string()).optional(),
  partnership: z.record(z.string(), z.string()).optional(),
});
export type ApplicationDraft = z.infer<typeof ApplicationDraftSchema>;

/** A Melp reviewer, named when one is assigned. */
const Reviewer = z.string().min(1).nullable();

export const ApplicationStateSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("not_started") }),
  z.object({ status: z.literal("draft"), draft: ApplicationDraftSchema, savedAt: Timestamp }),
  z.object({ status: z.literal("submitted"), track: PartnerTrackSchema, submittedAt: Timestamp, reviewer: Reviewer, expectedBy: Timestamp.nullable() }),
  /** Melp asked for changes: the partner edits the saved answers and submits again. */
  z.object({ status: z.literal("changes_requested"), draft: ApplicationDraftSchema, note: z.string().min(1), reviewer: Reviewer, requestedAt: Timestamp }),
  z.object({ status: z.literal("approved"), track: PartnerTrackSchema, decidedAt: Timestamp, reviewer: Reviewer }),
  z.object({ status: z.literal("rejected"), track: PartnerTrackSchema, decidedAt: Timestamp, reason: z.string().min(1).nullable() }),
]);
export type ApplicationState = z.infer<typeof ApplicationStateSchema>;

export const AgreementStateSchema = z.discriminatedUnion("status", [
  /** Opens after the application is approved. */
  z.object({ status: z.literal("locked") }),
  z.object({ status: z.literal("ready"), version: z.string().min(1) }),
  /** Signing started at the e-signature provider; waiting for its confirmation. */
  z.object({ status: z.literal("sent"), version: z.string().min(1), sentAt: Timestamp }),
  z.object({ status: z.literal("signed"), version: z.string().min(1), signedAt: Timestamp, signer: z.string().min(1) }),
  z.object({ status: z.literal("declined"), version: z.string().min(1), declinedAt: Timestamp }),
]);
export type AgreementState = z.infer<typeof AgreementStateSchema>;

/**
 * A masked identifier: mask characters, then at most the last four
 * characters, e.g. "•••• 4821". Anything longer is refused, so a full
 * account or tax number can never be shown by the portal.
 */
export const MaskedValueSchema = z.string().regex(/^[•*]{2,}\s?[0-9A-Za-z]{0,4}$/);

export const TaxFormSchema = z.enum(["w8ben_e", "w9"]);
export type TaxForm = z.infer<typeof TaxFormSchema>;

/*
 * Tax and bank states are strict: an unexpected field (such as a full
 * account number) fails validation instead of being silently dropped, so a
 * response that sends one to the browser is caught.
 */
const verificationBase = {
  locked: z.strictObject({ status: z.literal("locked") }),
  notStarted: z.strictObject({ status: z.literal("not_started") }),
};

export const TaxVerificationSchema = z.discriminatedUnion("status", [
  verificationBase.locked,
  verificationBase.notStarted.extend({ forms: z.array(TaxFormSchema).min(1) }),
  z.strictObject({ status: z.literal("in_review"), form: TaxFormSchema, masked: MaskedValueSchema, submittedAt: Timestamp }),
  z.strictObject({ status: z.literal("verified"), form: TaxFormSchema, masked: MaskedValueSchema, verifiedAt: Timestamp }),
  z.strictObject({ status: z.literal("rejected"), forms: z.array(TaxFormSchema).min(1), masked: MaskedValueSchema, reason: z.string().min(1).nullable(), rejectedAt: Timestamp }),
]);
export type TaxVerification = z.infer<typeof TaxVerificationSchema>;

export const BankVerificationSchema = z.discriminatedUnion("status", [
  verificationBase.locked,
  verificationBase.notStarted,
  z.strictObject({ status: z.literal("in_review"), holder: z.string().min(1), masked: MaskedValueSchema, submittedAt: Timestamp }),
  z.strictObject({ status: z.literal("verified"), holder: z.string().min(1), masked: MaskedValueSchema, verifiedAt: Timestamp }),
  z.strictObject({ status: z.literal("rejected"), holder: z.string().min(1), masked: MaskedValueSchema, reason: z.string().min(1).nullable(), rejectedAt: Timestamp }),
]);
export type BankVerification = z.infer<typeof BankVerificationSchema>;

/** Training completion is read from Enablement (B-8); until then the API reports `unavailable`. */
export const TrainingStateSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("locked") }),
  z.object({ status: z.literal("unavailable") }),
  z.object({ status: z.literal("assigned"), completed: z.int().nonnegative(), required: z.int().positive() }),
  z.object({ status: z.literal("complete"), completedAt: Timestamp }),
]);
export type TrainingState = z.infer<typeof TrainingStateSchema>;

/** GET /onboarding */
export const OnboardingResponseSchema = z.object({
  /** Tracks this program currently accepts applications for. */
  tracks: z.array(PartnerTrackSchema).min(1),
  application: ApplicationStateSchema,
  agreement: AgreementStateSchema,
  tax: TaxVerificationSchema,
  bank: BankVerificationSchema,
  training: TrainingStateSchema,
  refreshedAt: Timestamp,
});
export type OnboardingResponse = z.infer<typeof OnboardingResponseSchema>;

/**
 * POST /onboarding/agreement/signing: where the provider's signing page is.
 * HTTPS only, so a response can never navigate the portal to a `javascript:`
 * or other non-web URL. B-2 adds the provider's host once one is chosen.
 */
export const SigningSessionSchema = z.object({ url: z.url({ protocol: /^https$/ }) });
export type SigningSession = z.infer<typeof SigningSessionSchema>;

/** PUT /onboarding/verification/tax */
export const TaxSubmissionSchema = z.object({
  form: TaxFormSchema,
  legalName: Text,
  taxId: Text,
});
export type TaxSubmission = z.infer<typeof TaxSubmissionSchema>;

/** PUT /onboarding/verification/bank */
export const BankSubmissionSchema = z.object({
  holder: Text,
  /** Account number or IBAN. */
  account: Text,
  /** SWIFT/BIC or local routing code. */
  bankCode: Text,
  bankCountry: Text,
});
export type BankSubmission = z.infer<typeof BankSubmissionSchema>;
