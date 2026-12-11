import {
  ApplicationAnswersSchema,
  AudienceTypeSchema,
  CompanyAnswersSchema,
  CompanySizeSchema,
  CompanyVerticalSchema,
  ContactAnswersSchema,
  CountryRegionSchema,
  DepartmentSchema,
  PartnershipAnswersSchema,
  PromotionChannelSchema,
  type ApplicationAnswers,
  type ApplicationDraft,
  type PartnerTrack,
} from "@melp/contracts/draft";
import type { z } from "zod";

/** The three answer steps of the existing form; the fourth step is Review. */
export const SECTIONS = ["contact", "company", "partnership"] as const;
export type Section = (typeof SECTIONS)[number];
export type StepId = Section | "review";
export const STEPS: readonly StepId[] = [...SECTIONS, "review"];

export type Values = Readonly<Record<Section, Readonly<Record<string, string>>>>;
export type FieldError = "required" | "invalid";
export type FieldErrors = Readonly<Record<string, FieldError>>;

type InputType = "text" | "email" | "tel" | "url" | "select" | "textarea";

export type FieldDef = Readonly<{
  key: string;
  type: InputType;
  autoComplete?: string;
  /** Option identifiers for a select; labels come from messages. */
  options?: readonly string[];
  /** Asked only of affiliate applicants, as on melp.us. */
  affiliateOnly?: boolean;
  wide?: boolean;
}>;

/** Fields in the order of melp.us/partners/apply; the track picker opens the Partnership step. */
export const FIELDS: Readonly<Record<Section, readonly FieldDef[]>> = {
  contact: [
    { key: "firstName", type: "text", autoComplete: "given-name" },
    { key: "lastName", type: "text", autoComplete: "family-name" },
    { key: "workEmail", type: "email", autoComplete: "email" },
    { key: "phone", type: "tel", autoComplete: "tel" },
    { key: "jobTitle", type: "text", autoComplete: "organization-title" },
    { key: "department", type: "select", options: DepartmentSchema.options },
  ],
  company: [
    { key: "companyName", type: "text", autoComplete: "organization" },
    { key: "companyWebsite", type: "url", autoComplete: "url" },
    { key: "address", type: "text", autoComplete: "street-address", wide: true },
    { key: "city", type: "text", autoComplete: "address-level2" },
    { key: "postalCode", type: "text", autoComplete: "postal-code" },
    { key: "countryRegion", type: "select", options: CountryRegionSchema.options },
    { key: "companyVertical", type: "select", options: CompanyVerticalSchema.options },
    { key: "companySize", type: "select", options: CompanySizeSchema.options },
  ],
  partnership: [
    { key: "track", type: "select" },
    { key: "audienceType", type: "select", options: AudienceTypeSchema.options, affiliateOnly: true },
    { key: "promotionChannels", type: "select", options: PromotionChannelSchema.options, affiliateOnly: true },
    { key: "goals", type: "textarea", wide: true },
  ],
};

const SHAPES: Readonly<Record<Section, Readonly<Record<string, z.ZodType>>>> = {
  contact: ContactAnswersSchema.shape,
  company: CompanyAnswersSchema.shape,
  partnership: PartnershipAnswersSchema.shape,
};

/** The fields a step asks, given the chosen track. */
export function fieldsFor(section: Section, track: string | undefined): readonly FieldDef[] {
  return FIELDS[section].filter((f) => !f.affiliateOnly || track === "affiliate");
}

/** Errors for one step, checked against the contract's own schema for each field. */
export function validateSection(section: Section, values: Values): FieldErrors {
  const answers = values[section];
  const errors: Record<string, FieldError> = {};
  for (const field of fieldsFor(section, values.partnership.track)) {
    const value = answers[field.key]?.trim() ?? "";
    if (value === "") errors[field.key] = "required";
    else if (!SHAPES[section][field.key]?.safeParse(value).success) errors[field.key] = "invalid";
  }
  return errors;
}

/** The complete answers, or null while any step is incomplete. */
export function toAnswers(values: Values): ApplicationAnswers | null {
  const affiliate = values.partnership.track === "affiliate";
  const trimmed = (section: Section) =>
    Object.fromEntries(Object.entries(values[section]).map(([k, v]) => [k, v.trim()]));
  const partnership = trimmed("partnership");
  const parsed = ApplicationAnswersSchema.safeParse({
    contact: trimmed("contact"),
    company: trimmed("company"),
    partnership: {
      track: partnership.track,
      goals: partnership.goals,
      audienceType: affiliate ? partnership.audienceType : null,
      promotionChannels: affiliate ? partnership.promotionChannels : null,
    },
  });
  return parsed.success ? parsed.data : null;
}

/** Starting values: saved progress if any, with the signed-in email offered for a new application. */
export function initialValues(draft: ApplicationDraft | null, email: string, tracks: readonly PartnerTrack[]): Values {
  const onlyTrack = tracks.length === 1 ? tracks[0] : undefined;
  return {
    contact: draft?.contact ?? { workEmail: email },
    company: draft?.company ?? {},
    partnership: draft?.partnership ?? (onlyTrack ? { track: onlyTrack } : {}),
  };
}

/**
 * Lower and upper headcount of a company-size option, read from its identifier
 * ("11-50", "5001+") so the label can be formatted for the reader's locale.
 */
export function sizeBounds(id: string): Readonly<{ min: number; max: number | null }> | null {
  const match = /^(\d+)(?:-(\d+)|\+)$/.exec(id);
  if (!match) return null;
  return { min: Number(match[1]), max: match[2] === undefined ? null : Number(match[2]) };
}
