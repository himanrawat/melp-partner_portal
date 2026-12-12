import { z } from "zod";

/*
 * DRAFT — Marketing kit and brand requests (docs/PHASES.md, Module map row 9;
 * built in B-9 with `brand_asset`, `brand_request`, decisions, revocation and
 * the 7-day stop-use follow-up, and signed asset access in `files`). The UI
 * track (UI-9) builds against these shapes with fixtures. Not part of the
 * published OpenAPI document.
 *
 * Endpoints the portal expects (scoped to the active organization;
 * docs/PHASES.md API row "GET /brand-assets, POST/GET /brand-requests"):
 *   GET  /brand-assets      → BrandAssetsResponse
 *   GET  /brand-requests    → BrandRequestListResponse
 *   POST /brand-requests    BrandRequestCreate → BrandRequest
 *
 * Partner marketing sees approved assets and its organization's own requests.
 * Only a Melp brand approver decides or revokes, in the admin app
 * (POST /brand-requests/:id/decision), so the portal never sends a decision.
 */

const Timestamp = z.iso.datetime({ offset: true });
const Day = z.iso.date();
const HttpsUrl = z.url({ protocol: /^https$/ });

/** Each record once: ids are React keys in the portal. */
const uniqueIds = (items: readonly Readonly<{ id: string }>[]) => new Set(items.map((i) => i.id)).size === items.length;

export const BrandAssetKindSchema = z.enum(["logo", "partnership_lockup", "guidelines", "template", "image"]);
export type BrandAssetKind = z.infer<typeof BrandAssetKindSchema>;

/** How the asset file is reached: a signed link, or why there is none. */
export const AssetDownloadSchema = z.discriminatedUnion("state", [
  /** A signed, expiring HTTPS link from `files`. */
  z.strictObject({ state: z.literal("ready"), url: HttpsUrl }),
  /** The partnership lockup, before the partnership is approved. */
  z.strictObject({ state: z.literal("partnership_only") }),
  /** The signed link could not be made; Melp is retrying. The asset stays listed. */
  z.strictObject({ state: z.literal("failed") }),
]);
export type AssetDownload = z.infer<typeof AssetDownloadSchema>;

/** One asset Melp has approved for partner use. A revoked asset is absent. */
export const BrandAssetSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().min(1),
  summary: z.string().min(1),
  kind: BrandAssetKindSchema,
  /** File formats offered, as Melp labels them (e.g. "SVG"). */
  formats: z.array(z.string().min(1).max(12)).min(1),
  updatedAt: Timestamp,
  download: AssetDownloadSchema,
  /** The API's decision: this member may ask to use the asset now. */
  canRequest: z.boolean(),
}).refine((a) => a.download.state !== "partnership_only" || a.kind === "partnership_lockup", {
  message: "only the partnership lockup is limited to approved partnerships",
}).refine((a) => a.download.state !== "partnership_only" || !a.canRequest, {
  message: "an asset limited to approved partnerships cannot be requested before approval",
});
export type BrandAsset = z.infer<typeof BrandAssetSchema>;

/** Why there is no asset to show, and what the member does next. */
export const NoAssetsReasonSchema = z.enum([
  /** The partner application or agreement isn't finished yet. */
  "finish_onboarding",
  /** Melp is reviewing the application; the kit opens on approval. */
  "await_approval",
  /** Melp has not published any asset for this track yet. */
  "none_published",
]);
export type NoAssetsReason = z.infer<typeof NoAssetsReasonSchema>;

/** GET /brand-assets — the approved asset library. */
export const BrandAssetsResponseSchema = z.strictObject({
  items: z.array(BrandAssetSchema).refine(uniqueIds, { message: "each asset once" }),
  /** Set exactly when there is no asset: the next step the member is shown. */
  noAssets: NoAssetsReasonSchema.nullable(),
  refreshedAt: Timestamp,
}).refine((list) => (list.items.length === 0) === (list.noAssets !== null), {
  message: "a reason is given exactly when no asset is listed",
});
export type BrandAssetsResponse = z.infer<typeof BrandAssetsResponseSchema>;

/** Where the partner means to publish. Paid ads that use the Melp name need written approval. */
export const BrandUseChannelSchema = z.enum(["website", "social", "email", "print", "event", "paid_ads"]);
export type BrandUseChannel = z.infer<typeof BrandUseChannelSchema>;

export const BrandRequestStatusSchema = z.enum(["submitted", "changes_requested", "approved", "declined", "revoked"]);
export type BrandRequestStatus = z.infer<typeof BrandRequestStatusSchema>;

const Note = z.string().min(1).max(2000);

/** The Melp brand approver's decision. Every approval is written and carries its reference. */
export const BrandDecisionSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("waiting") }),
  z.strictObject({ state: z.literal("changes_requested"), decidedAt: Timestamp, note: Note }),
  z.strictObject({ state: z.literal("approved"), decidedAt: Timestamp, note: Note.nullable(), approvalRef: z.string().min(1).max(64) }),
  z.strictObject({ state: z.literal("declined"), decidedAt: Timestamp, note: Note }),
]);
export type BrandDecision = z.infer<typeof BrandDecisionSchema>;

/** A stop-use request on an approved use: the partner stops using the asset by `stopUseBy` (7 days after). */
export const BrandRevocationSchema = z.strictObject({
  revokedAt: Timestamp,
  reason: Note,
  stopUseBy: Day,
}).refine((r) => r.stopUseBy >= r.revokedAt.slice(0, 10), {
  message: "the stop-use day is not before the revocation",
});
export type BrandRevocation = z.infer<typeof BrandRevocationSchema>;

export const BrandEventKindSchema = z.enum(["submitted", "changes_requested", "approved", "declined", "revoked"]);
export type BrandEventKind = z.infer<typeof BrandEventKindSchema>;

/** One audited step in a request's history. */
export const BrandEventSchema = z.strictObject({
  id: z.string().min(1),
  kind: BrandEventKindSchema,
  at: Timestamp,
});
export type BrandEvent = z.infer<typeof BrandEventSchema>;

/** A request's status follows from its decision and revocation alone. */
export function brandRequestStatus(decision: BrandDecision, revocation: BrandRevocation | null): BrandRequestStatus {
  if (revocation !== null) return "revoked";
  return decision.state === "waiting" ? "submitted" : decision.state;
}

/** One request to use an asset, with its decision, any revocation and its history. */
export const BrandRequestSchema = z.strictObject({
  id: z.uuid(),
  /** Short reference shown to people, e.g. on a call with Melp. */
  reference: z.string().min(1).max(32),
  assetId: z.uuid(),
  /** The asset's name when the request was made: the asset itself may since have left the library. */
  assetName: z.string().min(1),
  channel: BrandUseChannelSchema,
  /** The intended use, in the partner's words. */
  description: Note,
  /** The day the partner means to publish, when it gave one. */
  publishOn: Day.nullable(),
  /** The earlier request this one revises after changes were requested. */
  revises: z.uuid().nullable(),
  status: BrandRequestStatusSchema,
  decision: BrandDecisionSchema,
  revocation: BrandRevocationSchema.nullable(),
  history: z.array(BrandEventSchema).min(1).refine(uniqueIds, { message: "each event once" }),
  /** The API's decision: this member may send a revised request now. */
  canRevise: z.boolean(),
  submittedAt: Timestamp,
  updatedAt: Timestamp,
}).refine((r) => r.status === brandRequestStatus(r.decision, r.revocation), {
  message: "the status follows from the decision and revocation",
}).refine((r) => r.revocation === null || r.decision.state === "approved", {
  message: "only an approved use can be revoked",
}).refine((r) => !r.canRevise || r.status === "changes_requested", {
  message: "a request is revised only after changes were requested",
});
export type BrandRequest = z.infer<typeof BrandRequestSchema>;

/** GET /brand-requests — the organization's requests, newest first. */
export const BrandRequestListResponseSchema = z.strictObject({
  items: z.array(BrandRequestSchema).refine(uniqueIds, { message: "each request once" }),
  refreshedAt: Timestamp,
});
export type BrandRequestListResponse = z.infer<typeof BrandRequestListResponseSchema>;

/** Field rules the portal checks before sending, and the API checks again. */
export const BrandRequestFieldSchemas = {
  description: z.string().trim().min(1).max(2000),
  publishOn: Day,
} as const;

/** POST /brand-requests. */
export const BrandRequestCreateSchema = z.strictObject({
  assetId: z.uuid(),
  channel: BrandUseChannelSchema,
  description: BrandRequestFieldSchemas.description,
  publishOn: Day.nullable(),
  revises: z.uuid().nullable(),
});
export type BrandRequestCreate = z.infer<typeof BrandRequestCreateSchema>;
