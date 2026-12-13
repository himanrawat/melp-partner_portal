import { z } from "zod";
import { boundedText, characterCount } from "../text.js";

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
 *   POST /brand-assets/:id/download-link → AssetDownloadLink (a fresh signed link, made when the member downloads)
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

/**
 * Whether the asset file can be downloaded, or why not. The signed link itself
 * is made only when the member downloads (AssetDownloadLink), so a page left
 * open never offers a link that has expired.
 */
export const AssetDownloadSchema = z.discriminatedUnion("state", [
  /** A signed link can be made from `files`. */
  z.strictObject({ state: z.literal("ready") }),
  /** The partnership lockup, before the partnership is approved. */
  z.strictObject({ state: z.literal("partnership_only") }),
  /** The signed link could not be made; Melp is retrying. The asset stays listed. */
  z.strictObject({ state: z.literal("failed") }),
]);
export type AssetDownload = z.infer<typeof AssetDownloadSchema>;

/** POST /brand-assets/:id/download-link — a signed, expiring HTTPS link to the file, made now. */
export const AssetDownloadLinkSchema = z.strictObject({
  url: HttpsUrl,
  expiresAt: Timestamp,
});
export type AssetDownloadLink = z.infer<typeof AssetDownloadLinkSchema>;

/** One asset Melp has approved for partner use. A revoked asset is absent. */
export const BrandAssetSchema = z
  .strictObject({
    id: z.uuid(),
    name: z.string().min(1),
    summary: z.string().min(1),
    kind: BrandAssetKindSchema,
    /** File formats offered, as Melp labels them (e.g. "SVG"). */
    formats: z
      .array(z.string().min(1).max(12))
      .min(1)
      .refine((labels) => new Set(labels).size === labels.length, { message: "each format once" }),
    updatedAt: Timestamp,
    download: AssetDownloadSchema,
    /** The API's decision: this member may ask to use the asset now. */
    canRequest: z.boolean(),
  })
  .refine((a) => a.download.state !== "partnership_only" || a.kind === "partnership_lockup", {
    message: "only the partnership lockup is limited to approved partnerships",
  })
  .refine((a) => a.download.state !== "partnership_only" || !a.canRequest, {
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
export const BrandAssetsResponseSchema = z
  .strictObject({
    items: z.array(BrandAssetSchema).refine(uniqueIds, { message: "each asset once" }),
    /** Set exactly when there is no asset: the next step the member is shown. */
    noAssets: NoAssetsReasonSchema.nullable(),
    refreshedAt: Timestamp,
  })
  .refine((list) => (list.items.length === 0) === (list.noAssets !== null), {
    message: "a reason is given exactly when no asset is listed",
  });
export type BrandAssetsResponse = z.infer<typeof BrandAssetsResponseSchema>;

/** Where the partner means to publish. Paid ads that use the Melp name need written approval. */
export const BrandUseChannelSchema = z.enum(["website", "social", "email", "print", "event", "paid_ads"]);
export type BrandUseChannel = z.infer<typeof BrandUseChannelSchema>;

export const BrandRequestStatusSchema = z.enum(["submitted", "changes_requested", "approved", "declined", "revoked"]);
export type BrandRequestStatus = z.infer<typeof BrandRequestStatusSchema>;

/** Longest note or intended use, in user-perceived characters. */
const NOTE_MAX = 2000;
const Note = z
  .string()
  .refine((text) => text.trim().length > 0, { message: "a note has visible text" })
  .refine((text) => characterCount(text) <= NOTE_MAX, { message: `at most ${NOTE_MAX} characters` });
/** The Melp brand approver who decided or revoked, by display name: every decision has an accountable owner. */
const Approver = z.string().min(1).max(120);

/** The Melp brand approver's decision. Every approval is written and carries its reference. */
export const BrandDecisionSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("waiting") }),
  z.strictObject({ state: z.literal("changes_requested"), decidedAt: Timestamp, decidedBy: Approver, note: Note }),
  z.strictObject({
    state: z.literal("approved"),
    decidedAt: Timestamp,
    decidedBy: Approver,
    note: Note.nullable(),
    approvalRef: z.string().min(1).max(64),
  }),
  z.strictObject({ state: z.literal("declined"), decidedAt: Timestamp, decidedBy: Approver, note: Note }),
]);
export type BrandDecision = z.infer<typeof BrandDecisionSchema>;

/** Days a partner has to stop using a revoked asset (docs/PHASES.md, Melp brand approver story: "partner use stops within 7 days"). */
export const STOP_USE_DAYS = 7;
const DAY_MS = 86_400_000;

/** A stop-use request on an approved use: the partner stops using the asset by `stopUseBy` (7 days after). */
export const BrandRevocationSchema = z
  .strictObject({
    revokedAt: Timestamp,
    revokedBy: Approver,
    reason: Note,
    stopUseBy: Day,
  })
  .refine((r) => r.stopUseBy >= r.revokedAt.slice(0, 10), {
    message: "the stop-use day is not before the revocation",
  })
  .refine(
    (r) =>
      Date.parse(`${r.stopUseBy}T00:00:00Z`) - Date.parse(`${r.revokedAt.slice(0, 10)}T00:00:00Z`) <=
      STOP_USE_DAYS * DAY_MS,
    {
      message: `partner use stops within ${STOP_USE_DAYS} days of a stop request`,
    },
  );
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

/**
 * The history is exactly the request's audited steps, in order: submitted,
 * then the decision if one was made, then the revocation if there was one,
 * each at the moment it was made and none earlier than the step before.
 */
function historyMatches(
  r: Readonly<{
    submittedAt: string;
    decision: BrandDecision;
    revocation: BrandRevocation | null;
    history: readonly BrandEvent[];
  }>,
): boolean {
  const steps: { kind: BrandEventKind; at: string }[] = [{ kind: "submitted", at: r.submittedAt }];
  if (r.decision.state !== "waiting") steps.push({ kind: r.decision.state, at: r.decision.decidedAt });
  if (r.revocation !== null) steps.push({ kind: "revoked", at: r.revocation.revokedAt });
  if (r.history.length !== steps.length) return false;
  return steps.every((step, n) => {
    const event = r.history.at(n);
    const before = n === 0 ? undefined : steps.at(n - 1);
    const inOrder = before === undefined || Date.parse(before.at) <= Date.parse(step.at);
    return event !== undefined && event.kind === step.kind && Date.parse(event.at) === Date.parse(step.at) && inOrder;
  });
}

/** A request's status follows from its decision and revocation alone. */
export function brandRequestStatus(decision: BrandDecision, revocation: BrandRevocation | null): BrandRequestStatus {
  if (revocation !== null) return "revoked";
  return decision.state === "waiting" ? "submitted" : decision.state;
}

/** One request to use an asset, with its decision, any revocation and its history. */
export const BrandRequestSchema = z
  .strictObject({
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
  })
  .refine((r) => r.status === brandRequestStatus(r.decision, r.revocation), {
    message: "the status follows from the decision and revocation",
  })
  .refine((r) => r.revocation === null || r.decision.state === "approved", {
    message: "only an approved use can be revoked",
  })
  .refine(historyMatches, {
    message: "the history records submission, decision and any revocation, in time order",
  })
  .refine((r) => !r.canRevise || r.status === "changes_requested", {
    message: "a request is revised only after changes were requested",
  });
export type BrandRequest = z.infer<typeof BrandRequestSchema>;

/** GET /brand-requests — the organization's requests, newest first. */
export const BrandRequestListResponseSchema = z.strictObject({
  items: z
    .array(BrandRequestSchema)
    .refine(uniqueIds, { message: "each request once" })
    .refine(
      (items) =>
        items.every((r, n) => {
          const before = items.at(n - 1);
          return n === 0 || before === undefined || Date.parse(before.submittedAt) >= Date.parse(r.submittedAt);
        }),
      { message: "newest first, by submission" },
    ),
  refreshedAt: Timestamp,
});
export type BrandRequestListResponse = z.infer<typeof BrandRequestListResponseSchema>;

/** Field rules the portal checks before sending, and the API checks again. */
export const BrandRequestFieldSchemas = {
  description: boundedText(1, NOTE_MAX),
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
