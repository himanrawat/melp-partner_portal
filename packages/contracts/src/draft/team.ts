import { z } from "zod";
import { PartnerRoleSchema } from "../identity.js";

/*
 * DRAFT — Team (docs/PHASES.md, Module map row 3; API row "GET/PATCH /team";
 * built in B-3, where invitations and role changes deferred by ADR 0008 are
 * delivered and audited). The UI track (UI-3) builds against these shapes
 * with fixtures. Not part of the published OpenAPI document.
 *
 * Endpoints the portal expects (scoped to the active organization):
 *   GET   /team                                → TeamResponse
 *   POST  /team/invitations          Invite    → TeamResponse
 *   POST  /team/invitations/:id/cancel  {}     → TeamResponse
 *   PATCH /team/members/:id          RoleChange → TeamResponse
 *
 * Only partner roles exist here: a partner admin can never grant a Melp role.
 * Rules such as keeping at least one partner admin belong to the API, which
 * answers 409 `conflict` when a change would break one.
 */

const Timestamp = z.iso.datetime({ offset: true });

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

export const TeamInvitationSchema = z.object({
  id: z.uuid(),
  email: z.string().min(1),
  role: PartnerRoleSchema,
  invitedAt: Timestamp,
  /** Name of the person who sent it, when still a member. */
  invitedBy: z.string().min(1).nullable(),
  expiresAt: Timestamp,
});
export type TeamInvitation = z.infer<typeof TeamInvitationSchema>;

/** GET /team */
export const TeamResponseSchema = z.object({
  members: z.array(TeamMemberSchema).min(1),
  invitations: z.array(TeamInvitationSchema),
  refreshedAt: Timestamp,
});
export type TeamResponse = z.infer<typeof TeamResponseSchema>;

/** POST /team/invitations */
export const InviteRequestSchema = z.object({
  email: z.email(),
  role: PartnerRoleSchema,
});
export type InviteRequest = z.infer<typeof InviteRequestSchema>;

/** PATCH /team/members/:id */
export const RoleChangeRequestSchema = z.object({ role: PartnerRoleSchema });
export type RoleChangeRequest = z.infer<typeof RoleChangeRequestSchema>;
