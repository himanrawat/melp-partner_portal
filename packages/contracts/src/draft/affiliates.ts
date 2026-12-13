import { z } from "zod";
import { boundedText, characterCount } from "../text.js";

/*
 * DRAFT — Affiliate links (docs/PHASES.md, Module map row 10; built in B-10
 * with `affiliate_link`, attribution and the attribution-policy rule kind,
 * whose attributed revenue reaches the ledger through the B-7 calculations).
 * The UI track (UI-10) builds against these shapes with fixtures. Not part
 * of the published OpenAPI document.
 *
 * Endpoints the portal expects (scoped to the active organization;
 * docs/PHASES.md API row "POST/GET /affiliate-links"):
 *   GET  /affiliate-links   → AffiliateLinksResponse
 *   POST /affiliate-links   AffiliateLinkCreate → AffiliateLink
 *
 * Track eligibility and own-organization roles apply. Affiliates never see
 * customer data: performance is counts only, never who clicked or signed up.
 */

const Timestamp = z.iso.datetime({ offset: true });
const HttpsUrl = z.url({ protocol: /^https$/ });

/** Each record once: ids are React keys in the portal. */
/** Longest link name, in user-perceived characters. */
const NAME_MAX = 80;

const uniqueIds = (items: readonly Readonly<{ id: string }>[]) => new Set(items.map((i) => i.id)).size === items.length;

/** Why this organization cannot have affiliate links, and what it does next. */
export const AffiliateIneligibleReasonSchema = z.enum([
  /** The partner application or agreement isn't finished yet. */
  "finish_onboarding",
  /** Melp is reviewing the application. */
  "await_approval",
  /** The organization's approved tracks don't include affiliate. */
  "track_not_eligible",
]);
export type AffiliateIneligibleReason = z.infer<typeof AffiliateIneligibleReasonSchema>;

export const AffiliateEligibilitySchema = z.discriminatedUnion("eligible", [
  z.strictObject({ eligible: z.literal(true) }),
  z.strictObject({ eligible: z.literal(false), reason: AffiliateIneligibleReasonSchema }),
]);
export type AffiliateEligibility = z.infer<typeof AffiliateEligibilitySchema>;

/** A Melp page a link can point to, as Melp offers them. `label` is in the language the portal asks for (Accept-Language). */
export const AffiliateDestinationSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
});
export type AffiliateDestination = z.infer<typeof AffiliateDestinationSchema>;

/** The attribution policy in force, as the commercial rules publish it. */
export const AttributionPolicySchema = z.strictObject({
  /** Days after a click within which a sign-up is credited to the link. */
  windowDays: z.int().min(1),
});
export type AttributionPolicy = z.infer<typeof AttributionPolicySchema>;

/** Counts only: never who clicked or signed up. */
export const LinkPerformanceSchema = z
  .discriminatedUnion("state", [
    /** No attribution data collected yet for this link. */
    z.strictObject({ state: z.literal("pending") }),
    z.strictObject({
      state: z.literal("ready"),
      clicks: z.int().min(0),
      signUps: z.int().min(0),
      /** Sign-ups that became paying customers and reach Earnings. */
      conversions: z.int().min(0),
      refreshedAt: Timestamp,
    }),
    /** Attribution could not be computed; Melp is retrying. No figure is shown. */
    z.strictObject({ state: z.literal("failed") }),
  ])
  .refine((p) => p.state !== "ready" || (p.signUps <= p.clicks && p.conversions <= p.signUps), {
    message: "each stage counts no more than the one before",
  });
export type LinkPerformance = z.infer<typeof LinkPerformanceSchema>;

export const AffiliateLinkStatusSchema = z.enum(["active", "paused"]);
export type AffiliateLinkStatus = z.infer<typeof AffiliateLinkStatusSchema>;

export const AffiliateLinkSchema = z.strictObject({
  id: z.uuid(),
  /** The partner's own name for the link, e.g. the campaign it is for. */
  name: z
    .string()
    .min(1)
    .refine((text) => characterCount(text) <= NAME_MAX, { message: `at most ${NAME_MAX} characters` }),
  destination: AffiliateDestinationSchema,
  /** The tracking link to share; HTTPS only. */
  url: HttpsUrl,
  /** Paused by Melp: clicks still reach Melp but are not attributed. */
  status: AffiliateLinkStatusSchema,
  performance: LinkPerformanceSchema,
  createdAt: Timestamp,
});
export type AffiliateLink = z.infer<typeof AffiliateLinkSchema>;

/** GET /affiliate-links — eligibility, the organization's links and what a new link can point to. */
export const AffiliateLinksResponseSchema = z
  .strictObject({
    eligibility: AffiliateEligibilitySchema,
    /** The API's decision: this member may create a link now. */
    canCreate: z.boolean(),
    destinations: z.array(AffiliateDestinationSchema).refine(uniqueIds, { message: "each destination once" }),
    /** null while no approved attribution policy is in force. */
    attribution: AttributionPolicySchema.nullable(),
    items: z.array(AffiliateLinkSchema).refine(uniqueIds, { message: "each link once" }),
    refreshedAt: Timestamp,
  })
  .refine((r) => r.eligibility.eligible || (r.items.length === 0 && !r.canCreate), {
    message: "an ineligible organization has no links and cannot create one",
  })
  .refine((r) => !r.canCreate || r.destinations.length > 0, {
    message: "a link can be created only when there is somewhere to point it",
  });
export type AffiliateLinksResponse = z.infer<typeof AffiliateLinksResponseSchema>;

/** Field rules the portal checks before sending, and the API checks again. */
export const AffiliateLinkFieldSchemas = {
  name: boundedText(1, NAME_MAX),
} as const;

/** POST /affiliate-links. */
export const AffiliateLinkCreateSchema = z.strictObject({
  name: AffiliateLinkFieldSchemas.name,
  destinationId: z.string().min(1),
});
export type AffiliateLinkCreate = z.infer<typeof AffiliateLinkCreateSchema>;
