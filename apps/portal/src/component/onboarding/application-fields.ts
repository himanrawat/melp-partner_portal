import {
  ApplicationAnswersSchema,
  AudienceTypeSchema,
  CompanyAnswersSchema,
  CompanySizeSchema,
  CompanyVerticalSchema,
  ContactAnswersSchema,
  CountryRegionSchema,
  PartnershipAnswersSchema,
  PromotionChannelSchema,
  type ApplicationAnswers,
  type ApplicationDraft,
  type PartnerTrack,
} from "@melp/contracts/draft";
import type { z } from "zod";

/** The answer groups of the contract (ApplicationDraft): what is saved and sent. */
export const SECTIONS = ["contact", "company", "partnership"] as const;
export type Section = (typeof SECTIONS)[number];

/**
 * The two screens of the application (ADR 0013): the person and their company
 * on one, the partnership on the other, which ends with a summary instead of
 * a separate review step.
 */
export const SCREENS = ["about", "partnership"] as const;
export type ScreenId = (typeof SCREENS)[number];
export const SCREEN_SECTIONS: Readonly<Record<ScreenId, readonly Section[]>> = {
  about: ["contact", "company"],
  partnership: ["partnership"],
};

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
  optional?: boolean;
  wide?: boolean;
  /** A select shown as radio chips or cards instead of a menu: for short lists. */
  picker?: "chips" | "cards";
}>;

/** Fields in the order of melp.us/partners/apply; the track picker opens the Partnership screen. */
export const FIELDS: Readonly<Record<Section, readonly FieldDef[]>> = {
  contact: [
    { key: "firstName", type: "text", autoComplete: "given-name" },
    { key: "lastName", type: "text", autoComplete: "family-name" },
    { key: "workEmail", type: "email", autoComplete: "email" },
    { key: "phone", type: "tel", autoComplete: "tel" },
    { key: "jobTitle", type: "text", autoComplete: "organization-title" },
  ],
  company: [
    { key: "companyName", type: "text", autoComplete: "organization" },
    { key: "companyWebsite", type: "url", autoComplete: "url" },
    { key: "countryRegion", type: "select", options: CountryRegionSchema.options },
    { key: "companyVertical", type: "select", options: CompanyVerticalSchema.options, picker: "chips", wide: true },
    { key: "companySize", type: "select", options: CompanySizeSchema.options, picker: "chips", wide: true },
  ],
  partnership: [
    { key: "track", type: "select", picker: "cards", wide: true },
    {
      key: "audienceType",
      type: "select",
      options: AudienceTypeSchema.options,
      affiliateOnly: true,
      picker: "chips",
      wide: true,
    },
    {
      key: "promotionChannels",
      type: "select",
      options: PromotionChannelSchema.options,
      affiliateOnly: true,
      picker: "chips",
      wide: true,
    },
    { key: "goals", type: "textarea", wide: true, optional: true },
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
    if (field.optional && value === "") continue;
    if (value === "") errors[field.key] = "required";
    else if (!SHAPES[section][field.key]?.safeParse(value).success) errors[field.key] = "invalid";
  }
  return errors;
}

/** Errors for every field of one screen. */
export function validateScreen(screen: ScreenId, values: Values): FieldErrors {
  return Object.assign({}, ...SCREEN_SECTIONS[screen].map((section) => validateSection(section, values)));
}

/** The section a field belongs to on a screen; keys are unique across the form. */
export function sectionOf(screen: ScreenId, key: string): Section {
  return SCREEN_SECTIONS[screen].find((section) => FIELDS[section].some((f) => f.key === key)) ?? "contact";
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
      goals: partnership.goals || null,
      audienceType: affiliate ? partnership.audienceType : null,
      promotionChannels: affiliate ? partnership.promotionChannels : null,
    },
  });
  return parsed.success ? parsed.data : null;
}

/** A saved step's answers, without the fields it has no answer for. */
function answered(step: Readonly<Record<string, string | undefined>> | undefined): Record<string, string> | undefined {
  if (step === undefined) return undefined;
  return Object.fromEntries(Object.entries(step).filter((entry): entry is [string, string] => entry[1] !== undefined));
}

/** What the portal already knows about the person: the sign-up's name and email. */
export type Prefill = Readonly<{ name: string; email: string }>;

/** The sign-up name as first and last name: the last word is the last name. */
export function splitName(name: string): Readonly<{ firstName: string; lastName: string }> {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return { firstName: words.join(""), lastName: "" };
  return { firstName: words.slice(0, -1).join(" "), lastName: words.at(-1) ?? "" };
}

/** Empty answers do not count, so a prefilled value fills them. */
const withGaps = (known: Readonly<Record<string, string>>, saved: Readonly<Record<string, string>> | undefined) => ({
  ...known,
  ...Object.fromEntries(Object.entries(saved ?? {}).filter(([, v]) => v.trim() !== "")),
});

/**
 * Starting values: saved progress (the API prefills it from sign-up), with
 * gaps filled from what the portal knows. The work email is always the
 * account's; the only open track is chosen.
 */
export function initialValues(
  draft: ApplicationDraft | null,
  prefill: Prefill,
  tracks: readonly PartnerTrack[],
): Values {
  const onlyTrack = tracks.length === 1 ? tracks[0] : undefined;
  const contact = withGaps(splitName(prefill.name), answered(draft?.contact));
  return {
    contact: { ...contact, workEmail: prefill.email },
    company: answered(draft?.company) ?? {},
    partnership: withGaps(onlyTrack ? { track: onlyTrack } : {}, answered(draft?.partnership)),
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
