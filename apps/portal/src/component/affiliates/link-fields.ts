import {
  AffiliateLinkCreateSchema,
  AffiliateLinkFieldSchemas,
  type AffiliateDestination,
  type AffiliateLinkCreate,
} from "@melp/contracts/draft";

export type LinkValues = Readonly<{ name: string; destinationId: string }>;
export type FieldName = keyof LinkValues;
/** `unavailable`: a destination the API no longer offers. */
export type FieldError = "required" | "invalid" | "unavailable";
export type LinkErrors = Readonly<Partial<Record<FieldName, FieldError>>>;

export const FIELD_ORDER: readonly FieldName[] = ["name", "destinationId"];

export const EMPTY_LINK: LinkValues = { name: "", destinationId: "" };

/** Errors for the form, checked with the contract's own rules and the destinations the API offers now. */
export function validate(values: LinkValues, destinations: readonly AffiliateDestination[]): LinkErrors {
  const errors: Partial<Record<FieldName, FieldError>> = {};
  if (values.name.trim() === "") errors.name = "required";
  else if (!AffiliateLinkFieldSchemas.name.safeParse(values.name).success) errors.name = "invalid";
  if (values.destinationId === "") errors.destinationId = "required";
  else if (!destinations.some((d) => d.id === values.destinationId)) errors.destinationId = "unavailable";
  return errors;
}

/** The request for a complete form, or null while anything is missing or invalid. */
export function toRequest(
  values: LinkValues,
  destinations: readonly AffiliateDestination[],
): AffiliateLinkCreate | null {
  if (Object.keys(validate(values, destinations)).length > 0) return null;
  const result = AffiliateLinkCreateSchema.safeParse(values);
  return result.success ? result.data : null;
}
