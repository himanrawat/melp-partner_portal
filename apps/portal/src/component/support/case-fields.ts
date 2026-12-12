import { SupportCaseCreateSchema, SupportCaseFieldSchemas, SupportCaseLimits, type SupportCaseCreate } from "@melp/contracts/draft";

/** The form as typed; topic is "" until one is chosen. */
export type CaseDraft = Readonly<{ subject: string; topic: string; description: string }>;
export type FieldName = keyof CaseDraft;
export type FieldError = "required" | "tooLong";
export type CaseErrors = Readonly<Partial<Record<FieldName, FieldError>>>;

export const FIELD_ORDER: readonly FieldName[] = ["subject", "topic", "description"];
export const EMPTY_DRAFT: CaseDraft = { subject: "", topic: "", description: "" };
export { SupportCaseLimits as CASE_LIMITS };

/** True once anything has been typed or chosen: the draft is worth keeping. */
export function hasDraft(draft: CaseDraft): boolean {
  return FIELD_ORDER.some((name) => draft[name].trim() !== "");
}

/** Errors for the form, checked with the contract's own rules. */
export function validate(draft: CaseDraft): CaseErrors {
  const errors: Partial<Record<FieldName, FieldError>> = {};
  for (const name of ["subject", "description"] as const) {
    if (draft[name].trim() === "") errors[name] = "required";
    else if (!SupportCaseFieldSchemas[name].safeParse(draft[name]).success) errors[name] = "tooLong";
  }
  if (!SupportCaseFieldSchemas.topic.safeParse(draft.topic).success) errors.topic = "required";
  return errors;
}

/** The request for a complete form, or null while anything is missing or invalid. */
export function toRequest(draft: CaseDraft): SupportCaseCreate | null {
  if (Object.keys(validate(draft)).length > 0) return null;
  const result = SupportCaseCreateSchema.safeParse(draft);
  return result.success ? result.data : null;
}
