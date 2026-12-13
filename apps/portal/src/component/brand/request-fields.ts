import {
  BrandRequestCreateSchema,
  BrandRequestFieldSchemas,
  BrandUseChannelSchema,
  type BrandAsset,
  type BrandRequestCreate,
} from "@melp/contracts/draft";

export type RequestValues = Readonly<{
  assetId: string;
  channel: string;
  description: string;
  publishOn: string;
}>;

export type FieldName = keyof RequestValues;
/** `unavailable`: a choice the API no longer offers (the asset left the library or can't be requested). */
export type FieldError = "required" | "invalid" | "unavailable";
export type RequestErrors = Readonly<Partial<Record<FieldName, FieldError>>>;

/** Fields in the order the form shows them, for focusing the first one with an error. */
export const FIELD_ORDER: readonly FieldName[] = ["assetId", "channel", "description", "publishOn"];

export function emptyRequest(assetId = ""): RequestValues {
  return { assetId, channel: "", description: "", publishOn: "" };
}

/**
 * Errors for the form, checked with the contract's own rules and the assets
 * the API offers now. A revision keeps its own request's asset, and only
 * that one: the API allowed the revision (canRevise), even if the asset has
 * since left the library.
 */
export function validate(
  values: RequestValues,
  assets: readonly BrandAsset[],
  revisedAssetId: string | null = null,
): RequestErrors {
  const errors: Partial<Record<FieldName, FieldError>> = {};
  // a revision is about the same asset as the request it revises; a new request may name any asset the API lets this member request
  const allowed =
    revisedAssetId === null
      ? assets.some((a) => a.id === values.assetId && a.canRequest)
      : values.assetId === revisedAssetId;
  if (values.assetId === "") errors.assetId = "required";
  else if (!allowed) errors.assetId = "unavailable";
  if (values.channel === "") errors.channel = "required";
  else if (!BrandUseChannelSchema.safeParse(values.channel).success) errors.channel = "invalid";
  if (values.description.trim() === "") errors.description = "required";
  else if (!BrandRequestFieldSchemas.description.safeParse(values.description).success) errors.description = "invalid";
  if (values.publishOn !== "" && !BrandRequestFieldSchemas.publishOn.safeParse(values.publishOn).success)
    errors.publishOn = "invalid";
  return errors;
}

/** The request for a complete form, or null while anything is missing or invalid. */
export function toRequest(
  values: RequestValues,
  assets: readonly BrandAsset[],
  revises: Readonly<{ id: string; assetId: string }> | null,
): BrandRequestCreate | null {
  if (Object.keys(validate(values, assets, revises?.assetId ?? null)).length > 0) return null;
  const result = BrandRequestCreateSchema.safeParse({
    assetId: values.assetId,
    channel: values.channel,
    description: values.description,
    publishOn: values.publishOn === "" ? null : values.publishOn,
    revises: revises?.id ?? null,
  });
  return result.success ? result.data : null;
}
