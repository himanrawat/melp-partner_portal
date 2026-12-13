import { z } from "zod";
import { PartnerRoleSchema, SlugSchema } from "./identity.js";
import { ApplicationAnswersSchema, ApplicationDraftSchema } from "./onboarding.js";

/**
 * Partner access (ADR 0010, docs/PARTNER_ACCESS_PLAN.md): self sign-up,
 * temporary passwords and the Melp staff review of partner requests.
 */

/** Better Auth's default bounds for an email + password credential. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
/** Display names and company names: long enough for real ones, short enough for a header. */
export const NAME_MAX = 120;

/**
 * Better Auth's error `code` (not an ErrorCode: Better Auth answers its own
 * routes) when a declined, closed account tries to sign in. HTTP 403.
 */
export const ACCOUNT_CLOSED = "ACCOUNT_CLOSED";

const PasswordSchema = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);
const NameSchema = z.string().trim().min(1).max(NAME_MAX);
const EmailSchema = z.string().trim().toLowerCase().pipe(z.email());

/** POST /sign-up (public). The work email's domain decides the organization. */
export const SignUpRequestSchema = z.object({
  name: NameSchema,
  email: EmailSchema,
  company: NameSchema,
  password: PasswordSchema,
});
export type SignUpRequest = z.infer<typeof SignUpRequestSchema>;

/** POST /me/password: replaces the current (often temporary) password. */
export const ChangePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1).max(PASSWORD_MAX),
  newPassword: PasswordSchema,
});
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

/** One person waiting for Melp to accept or decline their partner request. */
export const PartnerRequestSchema = z.object({
  userId: z.uuid(),
  name: z.string(),
  email: z.string(),
  organizationId: z.uuid(),
  organizationName: z.string(),
  /** Null for a public email domain. */
  emailDomain: z.string().nullable(),
  requestedAt: z.iso.datetime(),
  /** Where the organization's partner application stands (ADR 0011); null for one created before applications. */
  applicationStatus: z.enum(["draft", "submitted", "approved"]).nullable(),
  /**
   * `partner`: a new organization waiting for Melp. `join`: someone asking to
   * join an organization that allows members (ADR 0012); its admin may decide too.
   */
  kind: z.enum(["partner", "join"]),
});
export type PartnerRequest = z.infer<typeof PartnerRequestSchema>;

/** GET /staff/partner-requests */
export const PartnerRequestsResponseSchema = z.object({ requests: z.array(PartnerRequestSchema) });
export type PartnerRequestsResponse = z.infer<typeof PartnerRequestsResponseSchema>;

/**
 * POST /staff/partner-requests/:userId/accept. For a new partner Melp decides
 * whether the organization may have more members (required) and the first
 * person's role; when members are allowed, that person is normally its admin.
 * For a join request `allowMembers` is ignored and `role` is the newcomer's.
 */
export const AcceptPartnerRequestSchema = z.object({
  allowMembers: z.boolean().optional(),
  /** Defaults to partner admin for a new partner, partner sales for a join request. */
  role: PartnerRoleSchema.optional(),
});
export type AcceptPartnerRequest = z.input<typeof AcceptPartnerRequestSchema>;

/** POST /staff/partners: Melp creates an approved partner (website form or outreach). */
export const CreatePartnerRequestSchema = z.object({
  name: NameSchema,
  email: EmailSchema,
  company: NameSchema,
  allowMembers: z.boolean(),
  role: PartnerRoleSchema.default("partner_admin"),
});
export type CreatePartnerRequest = z.input<typeof CreatePartnerRequestSchema>;

/** The temporary password is shown once, to Melp, who sends it until partner emails exist. */
export const CreatePartnerResponseSchema = z.object({
  userId: z.uuid(),
  organizationId: z.uuid(),
  temporaryPassword: z.string(),
});
export type CreatePartnerResponse = z.infer<typeof CreatePartnerResponseSchema>;

/** GET /staff/organizations/:organizationId/application: what the partner told Melp (ADR 0011). */
export const StaffApplicationResponseSchema = z.object({
  organizationId: z.uuid(),
  status: z.enum(["draft", "submitted", "approved"]),
  /** Saved progress while a draft; what was submitted afterwards. */
  draft: ApplicationDraftSchema,
  answers: ApplicationAnswersSchema.nullable(),
  savedAt: z.iso.datetime(),
  submittedAt: z.iso.datetime().nullable(),
  decidedAt: z.iso.datetime().nullable(),
});
export type StaffApplicationResponse = z.infer<typeof StaffApplicationResponseSchema>;

/** An organization as Melp staff see and change it (ADR 0012). */
export const StaffOrganizationSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: SlugSchema,
  emailDomain: z.string().nullable(),
  allowMembers: z.boolean(),
});
export type StaffOrganization = z.infer<typeof StaffOrganizationSchema>;

/** One row of GET /staff/organizations. */
export const StaffOrganizationSummarySchema = StaffOrganizationSchema.extend({
  createdAt: z.iso.datetime(),
  /** Active members. */
  memberCount: z.number().int().min(0),
  /** Pending memberships: the first person's partner request, or join requests. */
  pendingCount: z.number().int().min(0),
  applicationStatus: z.enum(["draft", "submitted", "approved"]).nullable(),
  /** The admin accepted the partner agreement (ADR 0013). */
  agreementAccepted: z.boolean(),
  /** Null until the admin sends payout details or chooses "Add later". */
  payoutStatus: z.enum(["deferred", "in_review", "verified", "rejected"]).nullable(),
});
export type StaffOrganizationSummary = z.infer<typeof StaffOrganizationSummarySchema>;

/** GET /staff/organizations: every partner organization, newest first. */
export const StaffOrganizationsResponseSchema = z.object({ organizations: z.array(StaffOrganizationSummarySchema) });
export type StaffOrganizationsResponse = z.infer<typeof StaffOrganizationsResponseSchema>;

/** One person in GET /staff/organizations/:organizationId/members, whatever the membership's status. */
export const StaffMemberSchema = z.object({
  membershipId: z.uuid(),
  userId: z.uuid(),
  name: z.string(),
  email: z.string(),
  role: PartnerRoleSchema,
  status: z.enum(["pending", "active", "removed"]),
  approvalStatus: z.enum(["pending", "approved", "rejected"]),
  /** Still on a temporary password. */
  mustChangePassword: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type StaffMember = z.infer<typeof StaffMemberSchema>;

/** GET /staff/organizations/:organizationId/members. */
export const StaffMembersResponseSchema = z.object({
  organization: StaffOrganizationSchema,
  members: z.array(StaffMemberSchema),
});
export type StaffMembersResponse = z.infer<typeof StaffMembersResponseSchema>;

/** PATCH /staff/organizations/:organizationId: whether it may have more members, and its subdomain. */
export const UpdateOrganizationRequestSchema = z
  .object({
    allowMembers: z.boolean().optional(),
    slug: SlugSchema.optional(),
  })
  .refine((body) => body.allowMembers !== undefined || body.slug !== undefined, { message: "Nothing to change." });
export type UpdateOrganizationRequest = z.infer<typeof UpdateOrganizationRequestSchema>;

/** PATCH /staff/organizations/:organizationId/members/:userId: Melp changes any member's role, admin included. */
export const UpdateMembershipRequestSchema = z.object({ role: PartnerRoleSchema });
export type UpdateMembershipRequest = z.infer<typeof UpdateMembershipRequestSchema>;

/**
 * GET /staff/organizations/:organizationId/setup: the accepted agreement and
 * the payout details in full, for Melp to verify (ADR 0013). Staff only:
 * partners only ever see masked numbers.
 */
export const StaffSetupResponseSchema = z.object({
  agreement: z
    .object({
      version: z.string(),
      legalName: z.string(),
      address: z.string(),
      city: z.string(),
      postalCode: z.string(),
      signerName: z.string(),
      signerTitle: z.string(),
      acceptedAt: z.iso.datetime(),
    })
    .nullable(),
  payout: z
    .object({
      status: z.enum(["deferred", "in_review", "verified", "rejected"]),
      taxId: z.string().nullable(),
      holder: z.string().nullable(),
      account: z.string().nullable(),
      bankCode: z.string().nullable(),
      submittedAt: z.iso.datetime().nullable(),
      decidedAt: z.iso.datetime().nullable(),
      reason: z.string().nullable(),
    })
    .nullable(),
});
export type StaffSetupResponse = z.infer<typeof StaffSetupResponseSchema>;

/** POST /staff/organizations/:organizationId/payout/reject: why, shown to the partner. */
export const RejectPayoutRequestSchema = z.object({ reason: z.string().trim().min(1).max(500) });
export type RejectPayoutRequest = z.infer<typeof RejectPayoutRequestSchema>;
