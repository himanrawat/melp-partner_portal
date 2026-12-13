import { z } from "zod";
import { PartnerRoleSchema } from "./identity.js";

/*
 * GET /actions → ActionsResponse (docs/PHASES.md B-1; promoted from the draft
 * contract once the endpoint served its empty, denied and error cases).
 * B-1 serves an empty list; each later B-phase adds its own action types and
 * sources.
 *
 * Text is never sent: each action carries a type and typed parameters, and the
 * portal words it in the reader's locale. No business numbers appear here; any
 * figure an action mentions comes from the API as a parameter.
 */

/** Who acts next: Partner Center's "mandatory" vs "recommended", plus work waiting on Melp. */
export const ActionKindSchema = z.enum(["required", "waiting", "recommended"]);
export type ActionKind = z.infer<typeof ActionKindSchema>;

/** The Phase 1 module an action belongs to (docs/PHASES.md, Module map). */
export const ActionModuleSchema = z.enum([
  "home",
  "onboarding",
  "team",
  "deals",
  "customers",
  "quotes",
  "earnings",
  "enablement",
  "brand",
  "affiliates",
  "support",
]);
export type ActionModule = z.infer<typeof ActionModuleSchema>;

export const ActionOwnerSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("you") }),
  z.object({ kind: z.literal("role"), role: PartnerRoleSchema }),
  z.object({ kind: z.literal("melp"), name: z.string().min(1).nullable() }),
]);
export type ActionOwner = z.infer<typeof ActionOwnerSchema>;

const base = {
  id: z.uuid(),
  kind: ActionKindSchema,
  owner: ActionOwnerSchema,
  /** When the next step is due, if it has a deadline. */
  dueAt: z.iso.datetime({ offset: true }).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
};

/** One entry per action type; each module adds its own types in its B-phase. */
export const ActionItemSchema = z.discriminatedUnion("type", [
  z.object({
    ...base,
    type: z.literal("onboarding.agreement_sign"),
    module: z.literal("onboarding"),
    params: z.object({}),
  }),
  z.object({
    ...base,
    type: z.literal("onboarding.verification_needed"),
    module: z.literal("onboarding"),
    params: z.object({}),
  }),
  z.object({
    ...base,
    type: z.literal("deals.protection_expiring"),
    module: z.literal("deals"),
    params: z.object({ dealId: z.uuid(), customer: z.string().min(1) }),
  }),
  z.object({
    ...base,
    type: z.literal("deals.awaiting_decision"),
    module: z.literal("deals"),
    params: z.object({ dealId: z.uuid(), customer: z.string().min(1) }),
  }),
  z.object({
    ...base,
    type: z.literal("deals.terms_changed"),
    module: z.literal("deals"),
    /** Which approved rule changed and when the new version starts; the portal words it. */
    params: z.object({
      ruleKind: z.enum(["deal_policy", "business_calendar"]),
      effectiveFrom: z.iso.datetime({ offset: true }),
    }),
  }),
  z.object({
    ...base,
    type: z.literal("earnings.tax_form_renewal"),
    module: z.literal("earnings"),
    params: z.object({}),
  }),
  z.object({
    ...base,
    type: z.literal("enablement.training_incomplete"),
    module: z.literal("enablement"),
    params: z.object({ people: z.int().positive() }),
  }),
]);
export type ActionItem = z.infer<typeof ActionItemSchema>;
export type ActionType = ActionItem["type"];

export const ActionsResponseSchema = z.object({
  items: z.array(ActionItemSchema),
  /** When the server assembled this list; shown as the widget's freshness. */
  refreshedAt: z.iso.datetime({ offset: true }),
});
export type ActionsResponse = z.infer<typeof ActionsResponseSchema>;
