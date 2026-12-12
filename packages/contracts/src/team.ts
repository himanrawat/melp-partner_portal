import { z } from "zod";
import { NAME_MAX } from "./access.js";
import { PartnerRoleSchema } from "./identity.js";

/*
 * Team (ADR 0012, docs/PARTNER_ACCESS_PLAN.md Phase 3), scoped to the active
 * organization:
 *   GET   /team                                         → TeamResponse
 *   POST  /team/members                  AddMember      → AddMemberResponse
 *   PATCH /team/members/:id              RoleChange     → TeamResponse
 *   POST  /team/join-requests/:id/accept AcceptJoin     → TeamResponse
 *   POST  /team/join-requests/:id/decline {}            → TeamResponse
 *
 * Only the organization's partner admin manages it, and only with basic
 * roles: Melp alone makes or changes an admin. Adding members and accepting
 * join requests need Melp to allow the organization members (409 `conflict`
 * otherwise). Invitations by link (ADR 0008) are replaced by members added
 * with a temporary password.
 */

const Timestamp = z.iso.datetime({ offset: true });

/** Roles an organization's admin may give: every partner role but admin. */
export const BASIC_ROLES = ["partner_sales", "partner_finance", "partner_marketing"] as const;
export const BasicRoleSchema = z.enum(BASIC_ROLES);
export type BasicRole = z.infer<typeof BasicRoleSchema>;

export const TeamMemberSchema = z.object({
  /** The membership's id (organization_membership), not the user's. */
  id: z.uuid(),
  userId: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
  role: PartnerRoleSchema,
  joinedAt: Timestamp,
});
export type TeamMember = z.infer<typeof TeamMemberSchema>;

/** Someone from the company's email domain who signed up and asks to join. */
export const JoinRequestSchema = z.object({
  /** The pending membership's id. */
  id: z.uuid(),
  userId: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
  requestedAt: Timestamp,
});
export type JoinRequest = z.infer<typeof JoinRequestSchema>;

/** GET /team */
export const TeamResponseSchema = z.object({
  members: z.array(TeamMemberSchema).min(1),
  /** Only the organization's admin sees them; empty for everyone else. */
  joinRequests: z.array(JoinRequestSchema),
  /** Whether Melp allows the organization more members. */
  allowMembers: z.boolean(),
  refreshedAt: Timestamp,
});
export type TeamResponse = z.infer<typeof TeamResponseSchema>;

/** POST /team/members: a basic user with a temporary password, from the organization's email domain. */
export const AddMemberRequestSchema = z.object({
  name: z.string().trim().min(1).max(NAME_MAX),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  role: BasicRoleSchema,
});
export type AddMemberRequest = z.infer<typeof AddMemberRequestSchema>;

/** The temporary password is shown once, to the admin, who passes it on until partner emails exist. */
export const AddMemberResponseSchema = z.object({
  team: TeamResponseSchema,
  temporaryPassword: z.string(),
});
export type AddMemberResponse = z.infer<typeof AddMemberResponseSchema>;

/** PATCH /team/members/:id */
export const RoleChangeRequestSchema = z.object({ role: BasicRoleSchema });
export type RoleChangeRequest = z.infer<typeof RoleChangeRequestSchema>;

/** POST /team/join-requests/:id/accept */
export const AcceptJoinRequestSchema = z.object({ role: BasicRoleSchema });
export type AcceptJoinRequest = z.infer<typeof AcceptJoinRequestSchema>;
