import { z } from "zod";

/** Roles a user can hold in a partner organization (organization_membership.role). */
export const PARTNER_ROLES = ["partner_admin", "partner_sales", "partner_finance", "partner_marketing"] as const;
export const PartnerRoleSchema = z.enum(PARTNER_ROLES);

/** Recorded now; a Melp admin approves accounts later (ADR 0008). */
export const ApprovalStatusSchema = z.enum(["pending", "approved", "rejected"]);

export const MemberOrganizationSchema = z.object({
  id: z.uuid(),
  name: z.string(),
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
  }),
  /** Null until the user chooses one, or when its membership is no longer active. */
  activeOrganization: MemberOrganizationSchema.nullable(),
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
