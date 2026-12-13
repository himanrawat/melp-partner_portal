import { z } from "zod";
import { PartnerTrackSchema } from "./onboarding.js";

/*
 * Commercial rules (ADR 0002, ARCHITECTURE.md §7; docs/PHASES.md B-4).
 * Melp staff write rule versions through the staff API; a different staff
 * member approves them. Every business value (response time, protection
 * length, extensions, working days and holidays) exists only as the content
 * of an approved version: code never supplies one.
 *
 * Staff API (ADR 0010; docs/STAFF_API.md). Writes name the acting staff
 * member in the X-Melp-Staff-Actor header.
 *   GET   /staff/rules                                   → RuleSetsResponse
 *   POST  /staff/rules/sets                CreateRuleSet → RuleSetView
 *   POST  /staff/rules/sets/:id/versions   DraftRule     → RuleVersionView (a draft)
 *   PATCH /staff/rules/versions/:id        DraftRule     → RuleVersionView (drafts only)
 *   POST  /staff/rules/versions/:id/submit {}            → RuleVersionView
 *   GET   /staff/rules/versions/:id/impact               → RuleImpact
 *   POST  /staff/rules/versions/:id/approve ApproveRule  → RuleVersionView (never by its author)
 *   POST  /staff/rules/versions/:id/reject  RuleDecision → RuleVersionView
 *   POST  /staff/rules/versions/:id/withdraw RuleDecision → RuleVersionView (only before it starts)
 *   POST  /staff/rules/corrections         ProposeCorrection → RuleCorrectionView
 *   POST  /staff/rules/corrections/:id/apply  {}         → RuleCorrectionView (never by its proposer)
 *   POST  /staff/rules/corrections/:id/reject {}         → RuleCorrectionView
 */

const Timestamp = z.iso.datetime({ offset: true });
const Day = z.iso.date();

/** The rule kinds B-4 uses. Each kind's content has its own schema and schema version. */
export const RuleKindSchema = z.enum(["deal_policy", "business_calendar"]);
export type RuleKind = z.infer<typeof RuleKindSchema>;

/** Where a rule applies; the most specific approved one wins (partner, then track, then program). */
export const RuleScopeLevelSchema = z.enum(["program", "track", "partner"]);
export type RuleScopeLevel = z.infer<typeof RuleScopeLevelSchema>;

/**
 * deal_policy, schema version 1: Melp's deal registration terms. The bounds
 * only catch typing mistakes; they are not terms. Melp's values arrive in
 * approved versions.
 */
export const DealPolicyV1Schema = z.strictObject({
  /** Business days Melp aims to decide a registration within, counted with the business calendar. */
  responseBusinessDays: z.int().min(1).max(60),
  /** Calendar days protection lasts from acceptance. */
  protectionDays: z.int().min(1).max(730),
  /** Calendar days one extension adds. */
  extensionDays: z.int().min(1).max(365),
  /** How many extensions a deal may have. */
  maxExtensions: z.int().min(0).max(10),
});
export type DealPolicyV1 = z.infer<typeof DealPolicyV1Schema>;

function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** business_calendar, schema version 1: which days count as business days. */
export const BusinessCalendarV1Schema = z.strictObject({
  /** An IANA time zone, e.g. "Asia/Kolkata": the day a moment falls on is read there. */
  timeZone: z.string().min(1).max(64).refine(isTimeZone, { message: "an IANA time zone" }),
  /** Days of the week that are not business days: 0 Sunday … 6 Saturday. */
  weekendDays: z
    .array(z.int().min(0).max(6))
    .max(6)
    .refine((days) => new Set(days).size === days.length, { message: "each day once" }),
  /** Dates that are not business days, in the calendar's time zone. */
  holidays: z
    .array(Day)
    .max(400)
    .refine((days) => new Set(days).size === days.length, { message: "each date once" }),
});
export type BusinessCalendarV1 = z.infer<typeof BusinessCalendarV1Schema>;

/** The content schema and its version for each kind. */
export const RULE_CONTENT = {
  deal_policy: { schemaVersion: 1, schema: DealPolicyV1Schema },
  business_calendar: { schemaVersion: 1, schema: BusinessCalendarV1Schema },
} as const satisfies Record<RuleKind, { schemaVersion: number; schema: z.ZodType }>;

export const RuleVersionStatusSchema = z.enum(["draft", "in_review", "approved", "rejected", "withdrawn"]);
export type RuleVersionStatus = z.infer<typeof RuleVersionStatusSchema>;

/** A short code explaining a decision, e.g. "finance_signoff" or "typo". */
export const RuleReasonCodeSchema = z.string().regex(/^[a-z][a-z0-9_]{0,62}$/);

export const RuleVersionViewSchema = z.strictObject({
  id: z.uuid(),
  ruleSetId: z.uuid(),
  version: z.int().positive(),
  status: RuleVersionStatusSchema,
  schemaVersion: z.int().positive(),
  payload: z.unknown(),
  createdBy: z.uuid(),
  approvedBy: z.uuid().nullable(),
  approvedAt: Timestamp.nullable(),
  /** Half-open [effectiveFrom, effectiveTo); null `effectiveTo` means open-ended. */
  effectiveFrom: Timestamp.nullable(),
  effectiveTo: Timestamp.nullable(),
});
export type RuleVersionView = z.infer<typeof RuleVersionViewSchema>;

export const RuleSetViewSchema = z.strictObject({
  id: z.uuid(),
  kind: RuleKindSchema,
  scopeLevel: RuleScopeLevelSchema,
  scopeKey: z.string().min(1),
  versions: z.array(RuleVersionViewSchema),
});
export type RuleSetView = z.infer<typeof RuleSetViewSchema>;

export const RuleSetsResponseSchema = z.strictObject({ sets: z.array(RuleSetViewSchema) });
export type RuleSetsResponse = z.infer<typeof RuleSetsResponseSchema>;

/** POST /staff/rules/sets. The key names the scope: "program", a partner track, or an organization id. */
export const CreateRuleSetSchema = z.discriminatedUnion("scopeLevel", [
  z.strictObject({ kind: RuleKindSchema, scopeLevel: z.literal("program"), scopeKey: z.literal("program") }),
  z.strictObject({ kind: RuleKindSchema, scopeLevel: z.literal("track"), scopeKey: PartnerTrackSchema }),
  z.strictObject({ kind: RuleKindSchema, scopeLevel: z.literal("partner"), scopeKey: z.uuid() }),
]);
export type CreateRuleSet = z.infer<typeof CreateRuleSetSchema>;

/** A draft's content; the API checks it against the rule set's kind. */
export const DraftRuleSchema = z.strictObject({ payload: z.unknown() });
export type DraftRule = z.infer<typeof DraftRuleSchema>;

/** Approval: a future start, or null for "from the moment of approval". Never in the past. */
export const ApproveRuleSchema = z.strictObject({
  effectiveFrom: Timestamp.nullable(),
  reasonCode: RuleReasonCodeSchema,
});
export type ApproveRule = z.infer<typeof ApproveRuleSchema>;

export const RuleDecisionSchema = z.strictObject({ reasonCode: RuleReasonCodeSchema });
export type RuleDecision = z.infer<typeof RuleDecisionSchema>;

/** One field that differs between the version in force and the proposal. */
export const RuleFieldChangeSchema = z.strictObject({
  field: z.string().min(1),
  before: z.unknown(),
  after: z.unknown(),
});

/** GET /staff/rules/versions/:id/impact — what approving this version would change, before anyone approves it. */
export const RuleImpactSchema = z.strictObject({
  versionId: z.uuid(),
  /** The version in force now for the same rule set, if any. */
  current: RuleVersionViewSchema.nullable(),
  changes: z.array(RuleFieldChangeSchema),
  affected: z.strictObject({
    organizations: z.int().min(0),
    /** Registrations still waiting for Melp's decision. */
    openRegistrations: z.int().min(0),
    /** Protections now active: their terms stay as accepted unless a correction is applied. */
    activeProtections: z.int().min(0),
  }),
});
export type RuleImpact = z.infer<typeof RuleImpactSchema>;

/** POST /staff/rules/corrections — re-apply an approved deal policy to a deal's protection. */
export const ProposeCorrectionSchema = z.strictObject({
  dealId: z.uuid(),
  ruleVersionId: z.uuid(),
  reasonCode: RuleReasonCodeSchema,
});
export type ProposeCorrection = z.infer<typeof ProposeCorrectionSchema>;

const ProtectionTermsSchema = z.strictObject({
  endsAt: Timestamp,
  extensionDays: z.int().positive(),
  extensionsAllowed: z.int().min(0),
  policyVersionId: z.uuid(),
});

export const RuleCorrectionViewSchema = z.strictObject({
  id: z.uuid(),
  dealId: z.uuid(),
  ruleVersionId: z.uuid(),
  reasonCode: RuleReasonCodeSchema,
  status: z.enum(["proposed", "applied", "rejected"]),
  proposedBy: z.uuid(),
  decidedBy: z.uuid().nullable(),
  /** The protection's terms now, and what the correction would make them. */
  before: ProtectionTermsSchema,
  after: ProtectionTermsSchema,
});
export type RuleCorrectionView = z.infer<typeof RuleCorrectionViewSchema>;
