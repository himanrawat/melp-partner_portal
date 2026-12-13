import { z } from "zod";
import { CountryRegionSchema, PartnerTrackSchema } from "./onboarding.js";
import { boundedText } from "./text.js";

/*
 * Deals and referrals (docs/PHASES.md B-4; promoted from the draft contract
 * once its empty, denied and error cases were served). Scoped to the active
 * organization: partners see only their own deals. A distributor will also
 * see those its sub-resellers assign to it, as `inbound`; that is not built
 * yet, so the inbound tab is empty.
 *   GET  /deals?tab=&status=&q=        → DealListResponse
 *   GET  /deals/:id                    → DealDetail
 *   POST /deals                 RegisterRequest  → DealDetail
 *   PUT  /deals/:id/favorite    FavoriteRequest  → DealDetail
 * Expected later (the portal hides them while `actions` says false):
 *   POST /deals/:id/activity    AddInfoRequest   → DealDetail (the information Melp asked for)
 *   POST /deals/:id/extension   {}               → DealDetail
 *   POST /deals/:id/workspace   {}               → DealDetail (opens the joint Melp workspace)
 *
 * Melp staff decide through the staff API (StaffDeal* below, docs/STAFF_API.md).
 *
 * Every commercial value comes from the API, resolved from the active deal
 * policy and business calendar: the review target date, when protection ends,
 * how long an extension lasts and how many are allowed. The portal shows them
 * and never computes them. What a person may do next is in `actions`, so the
 * portal never re-implements the policy.
 *
 * Statuses, reasons and events are words the portal translates. Free text
 * (`note`) is written by people and shown as is.
 */

const Timestamp = z.iso.datetime({ offset: true });
const Day = z.iso.date();
const HttpsUrl = z.url({ protocol: /^https$/ });

export const DealKindSchema = z.enum(["deal", "referral"]);
export type DealKind = z.infer<typeof DealKindSchema>;

/** Outbound: registered by this partner. Inbound: shared with it (by Melp, or a sub-reseller assigning to its distributor). */
export const DealDirectionSchema = z.enum(["inbound", "outbound"]);
export type DealDirection = z.infer<typeof DealDirectionSchema>;

/** The Partner Center tab pattern: favorites cut across both directions. */
export const DealTabSchema = z.enum(["inbound", "outbound", "favorites"]);
export type DealTab = z.infer<typeof DealTabSchema>;

export const DealStatusSchema = z.enum([
  "submitted",
  "info_requested",
  "in_review",
  "accepted",
  "rejected",
  "conflict",
  "expired",
  "won",
  "lost",
]);
export type DealStatus = z.infer<typeof DealStatusSchema>;

/** Why Melp did not accept, or why a request was refused. */
export const DealReasonSchema = z.enum([
  "duplicate_registration",
  "existing_customer",
  "other_partner_owns",
  "outside_track",
  "missing_information",
  "not_permitted",
  "other",
]);
export type DealReason = z.infer<typeof DealReasonSchema>;

/** Whether the active account may register a kind, and if not, why. */
export const EligibilitySchema = z.discriminatedUnion("allowed", [
  z.strictObject({ allowed: z.literal(true) }),
  z.strictObject({ allowed: z.literal(false), reason: z.enum(["track", "onboarding", "role"]) }),
]);
export type Eligibility = z.infer<typeof EligibilitySchema>;

export const DealSummarySchema = z.strictObject({
  id: z.uuid(),
  kind: DealKindSchema,
  direction: DealDirectionSchema,
  favorite: z.boolean(),
  company: z.string().min(1),
  /** What the partner calls the opportunity; referrals may have none. */
  title: z.string().min(1).nullable(),
  status: DealStatusSchema,
  /** Deals only, once protection has started. */
  protectionEndsAt: Timestamp.nullable(),
  /** The member who registered it; null once they are no longer an active member. */
  owner: z.string().min(1).nullable(),
  updatedAt: Timestamp,
});
export type DealSummary = z.infer<typeof DealSummarySchema>;

/** GET /deals query: one tab, optionally narrowed by status and a search of company and title. */
export const DealListQuerySchema = z.strictObject({
  tab: DealTabSchema.default("outbound"),
  status: DealStatusSchema.optional(),
  q: boundedText(1, 200).optional(),
});
export type DealListQuery = z.infer<typeof DealListQuerySchema>;

/** GET /staff/deals query. */
export const StaffDealListQuerySchema = z.strictObject({ status: DealStatusSchema.optional() });

/** GET /deals — the list, its counts and its refresh time arrive together. */
export const DealListResponseSchema = z.strictObject({
  items: z.array(DealSummarySchema),
  /** Records in each tab before the status filter and search. */
  counts: z.strictObject({ inbound: z.int().min(0), outbound: z.int().min(0), favorites: z.int().min(0) }),
  /** Records matching the current tab, status filter and search. */
  total: z.int().min(0),
  track: PartnerTrackSchema.nullable(),
  eligibility: z.strictObject({ deal: EligibilitySchema, referral: EligibilitySchema }),
  refreshedAt: Timestamp,
});
export type DealListResponse = z.infer<typeof DealListResponseSchema>;

export const SubmissionSchema = z.strictObject({
  state: z.enum(["received", "info_requested"]),
  at: Timestamp,
});

export const ReviewSchema = z
  .strictObject({
    state: z.enum(["waiting", "in_review", "accepted", "rejected", "conflict"]),
    /** The tracked business-day target, resolved by the API from the business calendar. */
    dueBy: Timestamp.nullable(),
    decidedAt: Timestamp.nullable(),
    reason: DealReasonSchema.nullable(),
    note: z.string().min(1).nullable(),
  })
  .refine((r) => (r.state === "rejected" || r.state === "conflict") === (r.reason !== null), {
    message: "manual review records a reason for a rejection or conflict, and only then",
  });
export type Review = z.infer<typeof ReviewSchema>;

export const ProtectionSchema = z
  .strictObject({
    state: z.enum(["not_started", "active", "expired"]),
    startedAt: Timestamp.nullable(),
    endsAt: Timestamp.nullable(),
    /** The extension terms, fixed when protection starts; null before that. */
    extension: z
      .strictObject({
        /** From the deal policy in force when protection started. */
        days: z.int().positive(),
        allowed: z.int().min(0),
        used: z.int().min(0),
        state: z.enum(["none", "requested", "granted", "denied"]),
        reason: DealReasonSchema.nullable(),
      })
      .refine((e) => e.used <= e.allowed, { message: "more extensions used than allowed" })
      .nullable(),
  })
  .refine((p) => p.state === "not_started" || (p.startedAt !== null && p.endsAt !== null && p.extension !== null), {
    // protection that started (active or expired) has the dates its countdown and history show, and its terms
    message: "started protection needs startedAt, endsAt and its extension terms",
  });
export type Protection = z.infer<typeof ProtectionSchema>;

export const WorkspaceSchema = z
  .strictObject({
    state: z.enum(["not_available", "available", "creating", "ready", "failed"]),
    url: HttpsUrl.nullable(),
  })
  .refine((w) => w.state !== "ready" || w.url !== null, { message: "a ready workspace needs its url" });
export type Workspace = z.infer<typeof WorkspaceSchema>;

export const ActivityEventSchema = z.enum([
  "submitted",
  "info_requested",
  "info_added",
  "review_started",
  "accepted",
  "rejected",
  "conflict_found",
  "extension_requested",
  "extension_granted",
  "extension_denied",
  "workspace_created",
  "protection_expired",
  "note",
]);
export type ActivityEvent = z.infer<typeof ActivityEventSchema>;

export const ActivitySchema = z.strictObject({
  id: z.uuid(),
  at: Timestamp,
  actor: z.strictObject({ kind: z.enum(["partner", "melp", "system"]), name: z.string().min(1).nullable() }),
  event: ActivityEventSchema,
  note: z.string().min(1).nullable(),
});
export type Activity = z.infer<typeof ActivitySchema>;

const CustomerSchema = z.strictObject({
  company: boundedText(1, 200),
  website: HttpsUrl.nullable(),
  country: CountryRegionSchema,
});
const ContactSchema = z.strictObject({
  name: boundedText(1, 200),
  email: z.email(),
  title: boundedText(1, 200).nullable(),
});
const OpportunitySchema = z.strictObject({
  title: boundedText(1, 200),
  description: boundedText(1, 2000),
  /** The partner's own estimate; never a Melp figure. */
  seats: z.int().positive().nullable(),
  expectedCloseOn: Day.nullable(),
});
/** The partner's free-text notes on a registration. */
const NotesSchema = boundedText(0, 2000).nullable();

const DetailBase = {
  ...DealSummarySchema.shape,
  customer: CustomerSchema,
  contact: ContactSchema,
  notes: z.string().min(1).nullable(),
  /** Null once the person is no longer an active member. */
  submittedBy: z.string().min(1).nullable(),
  submission: SubmissionSchema,
  review: ReviewSchema,
  /** What the signed-in person may do now, decided by the API. */
  actions: z.strictObject({ extend: z.boolean(), createWorkspace: z.boolean(), addInfo: z.boolean() }),
  activity: z.array(ActivitySchema),
  refreshedAt: Timestamp,
};

/** GET /deals/:id — a referral shows status only: no protection or workspace. */
export const DealDetailSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    ...DetailBase,
    kind: z.literal("deal"),
    opportunity: OpportunitySchema,
    protection: ProtectionSchema,
    workspace: WorkspaceSchema,
  }),
  z.strictObject({ ...DetailBase, kind: z.literal("referral") }),
]);
export type DealDetail = z.infer<typeof DealDetailSchema>;

/** POST /deals */
export const RegisterRequestSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("deal"),
    customer: CustomerSchema,
    contact: ContactSchema,
    opportunity: OpportunitySchema,
    notes: NotesSchema,
  }),
  z.strictObject({ kind: z.literal("referral"), customer: CustomerSchema, contact: ContactSchema, notes: NotesSchema }),
]);
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

/** Field schemas the registration form validates with, so the form and the API agree. */
export const RegisterFieldSchemas = {
  company: CustomerSchema.shape.company,
  website: CustomerSchema.shape.website,
  country: CustomerSchema.shape.country,
  contactName: ContactSchema.shape.name,
  contactEmail: ContactSchema.shape.email,
  contactTitle: ContactSchema.shape.title,
  title: OpportunitySchema.shape.title,
  description: OpportunitySchema.shape.description,
  seats: OpportunitySchema.shape.seats,
  expectedCloseOn: OpportunitySchema.shape.expectedCloseOn,
  notes: NotesSchema,
} as const;

/** POST /deals/:id/activity — the partner's answer when Melp asked for more information (`actions.addInfo`). */
export const AddInfoRequestSchema = z.strictObject({ note: boundedText(1, 2000) });
export type AddInfoRequest = z.infer<typeof AddInfoRequestSchema>;

/** PUT /deals/:id/favorite */
export const FavoriteRequestSchema = z.strictObject({ favorite: z.boolean() });
export type FavoriteRequest = z.infer<typeof FavoriteRequestSchema>;

/*
 * Staff API (ADR 0010; docs/STAFF_API.md), for Melp's admin app. Every write
 * names the acting staff member in the X-Melp-Staff-Actor header.
 *   GET  /staff/deals?status=                       → StaffDealsResponse
 *   GET  /staff/deals/:id                           → StaffDealDetail
 *   POST /staff/deals/:id/review        {}          → StaffDealDetail (manual CRM conflict review started)
 *   POST /staff/deals/:id/decision      StaffDecision → StaffDealDetail
 */

/** Another registration or protection for the same customer (the manual CRM conflict review's evidence). */
export const StaffDealConflictSchema = z.strictObject({
  id: z.uuid(),
  kind: DealKindSchema,
  organizationId: z.uuid(),
  organizationName: z.string().min(1),
  status: DealStatusSchema,
  protectionEndsAt: Timestamp.nullable(),
});
export type StaffDealConflict = z.infer<typeof StaffDealConflictSchema>;

export const StaffDealSummarySchema = z.strictObject({
  id: z.uuid(),
  kind: DealKindSchema,
  organizationId: z.uuid(),
  organizationName: z.string().min(1),
  company: z.string().min(1),
  status: DealStatusSchema,
  /** The review target from the approved deal policy and calendar at submission; null when none was approved. */
  reviewDueAt: Timestamp.nullable(),
  createdAt: Timestamp,
});
export type StaffDealSummary = z.infer<typeof StaffDealSummarySchema>;

export const StaffDealsResponseSchema = z.strictObject({ items: z.array(StaffDealSummarySchema) });
export type StaffDealsResponse = z.infer<typeof StaffDealsResponseSchema>;

export const StaffDealDetailSchema = z.strictObject({
  ...StaffDealSummarySchema.shape,
  customer: CustomerSchema,
  contact: ContactSchema,
  /** How the customer is matched across partners (lower-case website host or company, with the country). */
  customerKey: z.string().min(1),
  conflicts: z.array(StaffDealConflictSchema),
  protection: z
    .strictObject({ state: z.enum(["active", "released"]), startedAt: Timestamp, endsAt: Timestamp })
    .nullable(),
});
export type StaffDealDetail = z.infer<typeof StaffDealDetailSchema>;

/** POST /staff/deals/:id/decision — a rejection or conflict records its reason. */
export const StaffDecisionSchema = z.discriminatedUnion("decision", [
  z.strictObject({ decision: z.literal("accepted"), note: boundedText(1, 2000).nullable() }),
  z.strictObject({
    decision: z.enum(["rejected", "conflict"]),
    reason: DealReasonSchema,
    note: boundedText(1, 2000).nullable(),
  }),
]);
export type StaffDecision = z.infer<typeof StaffDecisionSchema>;
