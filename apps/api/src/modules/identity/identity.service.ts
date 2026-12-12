import { Injectable } from "@nestjs/common";
import type { MemberOrganization, MeResponse } from "@melp/contracts";
import { schema } from "@melp/db";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { RequestIdentity } from "../../platform/auth/identity.js";
import { Database, type Tx } from "../../platform/database/database.js";
import type { TenantContext } from "../../platform/database/tenant-context.js";
import { ApiError } from "../../platform/errors/api-error.js";

const { authSession, authUser, organization, organizationMembership } = schema;

/** The signed-in user's own profile, organizations and active organization (ADR 0008). */
@Injectable()
export class IdentityService {
  constructor(private readonly database: Database) {}

  /** Profiles visible in the caller's tenant transaction, for organization-owned member lists. */
  async memberProfiles(tx: Tx, userIds: readonly string[]): Promise<ReadonlyArray<{ id: string; name: string; email: string }>> {
    if (userIds.length === 0) return [];
    return tx.select({ id: authUser.id, name: authUser.name, email: authUser.email })
      .from(authUser).where(inArray(authUser.id, [...userIds]));
  }

  me(identity: RequestIdentity): Promise<MeResponse> {
    return this.database.withUser(identity.userId, async (tx) => {
      const [user] = await tx
        .select({ id: authUser.id, email: authUser.email, name: authUser.name, approvalStatus: authUser.approvalStatus })
        .from(authUser)
        .where(eq(authUser.id, identity.userId));
      if (!user) throw new ApiError("unauthenticated", "Sign in to continue.");
      const active = identity.activeOrganizationId
        ? await this.activeMembership(tx, identity.userId, identity.activeOrganizationId)
        : undefined;
      return {
        user: { ...user, approvalStatus: user.approvalStatus as MeResponse["user"]["approvalStatus"] },
        activeOrganization: active ?? null,
      };
    });
  }

  organizations(identity: RequestIdentity): Promise<MemberOrganization[]> {
    return this.database.withUser(identity.userId, (tx) => this.memberships(tx, identity.userId));
  }

  /** Points the current session at an organization the user is an active member of; 404 otherwise. */
  setActiveOrganization(identity: RequestIdentity, organizationId: string): Promise<MemberOrganization> {
    return this.database.withUser(identity.userId, async (tx) => {
      const membership = await this.activeMembership(tx, identity.userId, organizationId);
      if (!membership) throw new ApiError("not_found", "You are not a member of that organization.");
      const [updated] = await tx
        .update(authSession)
        .set({ activeOrganizationId: organizationId })
        .where(and(eq(authSession.id, identity.sessionId), eq(authSession.userId, identity.userId)))
        .returning({ id: authSession.id });
      // The session ended (signed out elsewhere) after the guard read it.
      if (!updated) throw new ApiError("unauthenticated", "Sign in to continue.");
      return membership;
    });
  }

  /**
   * The tenant context for an organization-scoped request: the session's
   * active organization, re-checked against an active membership on every
   * request so a removed member loses access immediately.
   */
  async tenantContext(identity: RequestIdentity): Promise<TenantContext> {
    const organizationId = identity.activeOrganizationId;
    if (!organizationId) throw new ApiError("forbidden", "Choose an organization first.");
    const membership = await this.database.withUser(identity.userId, (tx) =>
      this.activeMembership(tx, identity.userId, organizationId),
    );
    if (!membership) throw new ApiError("forbidden", "You no longer have access to that organization.");
    return { organizationId, userId: identity.userId, actorKind: "partner_member" };
  }

  private async memberships(tx: Tx, userId: string, organizationId?: string): Promise<MemberOrganization[]> {
    const rows = await tx
      .select({ id: organization.id, name: organization.name, role: organizationMembership.role })
      .from(organizationMembership)
      .innerJoin(organization, eq(organization.id, organizationMembership.organizationId))
      .where(
        and(
          eq(organizationMembership.userId, userId),
          eq(organizationMembership.status, "active"),
          organizationId ? eq(organizationMembership.organizationId, organizationId) : undefined,
        ),
      )
      .orderBy(asc(organization.name));
    return rows.map((r) => ({ ...r, role: r.role as MemberOrganization["role"] }));
  }

  private async activeMembership(tx: Tx, userId: string, organizationId: string): Promise<MemberOrganization | undefined> {
    return (await this.memberships(tx, userId, organizationId))[0];
  }
}
