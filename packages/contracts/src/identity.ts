import { z } from "zod";

/** Roles a user can hold in a partner organization (organization_membership.role). */
export const PARTNER_ROLES = ["partner_admin", "partner_sales", "partner_finance", "partner_marketing"] as const;
export const PartnerRoleSchema = z.enum(PARTNER_ROLES);

/** Set by Melp staff; only an approved account reaches partner data (ADR 0010). */
export const ApprovalStatusSchema = z.enum(["pending", "approved", "rejected"]);

/** An organization's subdomain label (`abc` in abc.melppartner.com, ADR 0012). */
export const SlugSchema = z.string().regex(/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/);

export const MemberOrganizationSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  /** Its subdomain label, unique across organizations. */
  slug: SlugSchema,
  role: PartnerRoleSchema,
});
export type MemberOrganization = z.infer<typeof MemberOrganizationSchema>;

/** GET /me */
export const MeResponseSchema = z.object({
  user: z.object({
    id: z.uuid(),
    email: z.string(),
    name: z.string(),
    approvalStatus: ApprovalStatusSchema,
    /** Signed in with a temporary password: the portal asks for a new one before anything else. */
    mustChangePassword: z.boolean(),
    /**
     * The person is the admin of an organization whose partner application is
     * not submitted yet (ADR 0011): the portal shows onboarding before
     * anything else, and the API refuses partner data until it is.
     */
    onboardingRequired: z.boolean(),
  }),
  /** Null until the user chooses one, or when its membership is no longer active. */
  activeOrganization: MemberOrganizationSchema.nullable(),
  /**
   * The person signed up from a company domain that already has an
   * organization and waits for its admin (or Melp) to accept them (ADR 0012).
   * Null otherwise, including while Melp reviews a new partner.
   */
  joinRequest: z.object({ organizationName: z.string() }).nullable(),
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

/** GET /me/organizations */
export const MyOrganizationsResponseSchema = z.object({
  organizations: z.array(MemberOrganizationSchema),
});
export type MyOrganizationsResponse = z.infer<typeof MyOrganizationsResponseSchema>;

/** PUT /me/active-organization */
export const SetActiveOrganizationRequestSchema = z.object({ organizationId: z.uuid() });
export type SetActiveOrganizationRequest = z.infer<typeof SetActiveOrganizationRequestSchema>;
