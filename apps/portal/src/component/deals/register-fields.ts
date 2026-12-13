import {
  CountryRegionSchema,
  RegisterFieldSchemas,
  RegisterRequestSchema,
  type DealKind,
  type RegisterRequest,
} from "@melp/contracts/draft";

export type FieldKey = keyof typeof RegisterFieldSchemas;
export type Values = Readonly<Partial<Record<FieldKey, string>>>;
export type FieldError = "required" | "invalid";
export type FieldErrors = Readonly<Partial<Record<FieldKey, FieldError>>>;

export type FieldDef = Readonly<{
  key: FieldKey;
  type: "text" | "email" | "url" | "number" | "date" | "select" | "textarea";
  optional?: boolean;
  autoComplete?: string;
  /** Option identifiers for a select; labels come from messages. */
  options?: readonly string[];
  wide?: boolean;
}>;

export type FieldGroup = Readonly<{
  id: "customer" | "contact" | "opportunity" | "notes";
  fields: readonly FieldDef[];
}>;

const CUSTOMER: FieldGroup = {
  id: "customer",
  fields: [
    { key: "company", type: "text", autoComplete: "off" },
    { key: "website", type: "url", optional: true, autoComplete: "off" },
    { key: "country", type: "select", options: CountryRegionSchema.options },
  ],
};
const CONTACT: FieldGroup = {
  id: "contact",
  fields: [
    { key: "contactName", type: "text", autoComplete: "off" },
    { key: "contactEmail", type: "email", autoComplete: "off" },
    { key: "contactTitle", type: "text", optional: true, autoComplete: "off" },
  ],
};
const OPPORTUNITY: FieldGroup = {
  id: "opportunity",
  fields: [
    { key: "title", type: "text", wide: true },
    { key: "description", type: "textarea", wide: true },
    { key: "seats", type: "number", optional: true },
    { key: "expectedCloseOn", type: "date", optional: true },
  ],
};
const NOTES: FieldGroup = { id: "notes", fields: [{ key: "notes", type: "textarea", optional: true, wide: true }] };

/** A deal asks about the opportunity; a referral only who to contact. */
export function groupsFor(kind: DealKind): readonly FieldGroup[] {
  return kind === "deal" ? [CUSTOMER, CONTACT, OPPORTUNITY, NOTES] : [CUSTOMER, CONTACT, NOTES];
}

const WHOLE_NUMBER = /^\d+$/;

/** What a field's text becomes in the request; empty optional text is null. */
function parsed(field: FieldDef, raw: string): unknown {
  const value = raw.trim();
  if (value === "") return null;
  if (field.type === "number") return WHOLE_NUMBER.test(value) ? Number(value) : Number.NaN;
  return value;
}

/** Errors for the form, checked with the contract's own field schemas. */
export function validate(kind: DealKind, values: Values): FieldErrors {
  const errors: Partial<Record<FieldKey, FieldError>> = {};
  for (const field of groupsFor(kind).flatMap((g) => g.fields)) {
    const value = parsed(field, values[field.key] ?? "");
    if (value === null) {
      if (!field.optional) errors[field.key] = "required";
      continue;
    }
    if (!RegisterFieldSchemas[field.key].safeParse(value).success) errors[field.key] = "invalid";
  }
  return errors;
}

/** The request for a complete form, or null while anything is missing or invalid. */
export function toRequest(kind: DealKind, values: Values): RegisterRequest | null {
  const v = (key: FieldKey) => parsed({ key, type: key === "seats" ? "number" : "text" }, values[key] ?? "");
  const base = {
    customer: { company: v("company"), website: v("website"), country: v("country") },
    contact: { name: v("contactName"), email: v("contactEmail"), title: v("contactTitle") },
    notes: v("notes"),
  };
  const request =
    kind === "deal"
      ? {
          ...base,
          kind,
          opportunity: {
            title: v("title"),
            description: v("description"),
            seats: v("seats"),
            expectedCloseOn: v("expectedCloseOn"),
          },
        }
      : { ...base, kind };
  const result = RegisterRequestSchema.safeParse(request);
  return result.success ? result.data : null;
}
