import { Injectable } from "@nestjs/common";
import type { MemberOrganization, MeResponse } from "@melp/contracts";
import { schema } from "@melp/db";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { Applications } from "../applications/applications.public.js";
import type { RequestIdentity } from "../../platform/auth/identity.js";
import { Database, type Tx } from "../../platform/database/database.js";
import type { TenantContext } from "../../platform/database/tenant-context.js";
import { ApiError } from "../../platform/errors/api-error.js";

const { authSession, authUser, organization, organizationMembership, permissionGrant } = schema;
const ADMIN_ROLE = "partner_admin";

/** The signed-in user's own profile, organizations and active organization (ADR 0008). */
@Injectable()
export class IdentityService {
  constructor(
    private readonly database: Database,
    private readonly applications: Applications,
  ) {}

  /** Profiles visible in the caller's tenant transaction, for organization-owned member lists. */
  async memberProfiles(
    tx: Tx,
    userIds: readonly string[],
  ): Promise<ReadonlyArray<{ id: string; name: string; email: string }>> {
    if (userIds.length === 0) return [];
    return tx
      .select({ id: authUser.id, name: authUser.name, email: authUser.email })
      .from(authUser)
      .where(inArray(authUser.id, [...userIds]));
  }

  /** What the caller's role allows in the active organization, inside its tenant transaction. */
  async permissions(tx: Tx, ctx: TenantContext): Promise<ReadonlySet<string>> {
    const rows = await tx
      .select({ permission: permissionGrant.permission })
      .from(organizationMembership)
      .innerJoin(permissionGrant, eq(permissionGrant.roleName, organizationMembership.role))
      .where(
        and(
          eq(organizationMembership.organizationId, ctx.organizationId),
          eq(organizationMembership.userId, ctx.userId),
          eq(organizationMembership.status, "active"),
        ),
      );
    return new Set(rows.map((row) => row.permission));
  }

  me(identity: RequestIdentity): Promise<MeResponse> {
    return this.database.withUser(identity.userId, async (tx) => {
      const [user] = await tx
        .select({
          id: authUser.id,
          email: authUser.email,
          name: authUser.name,
          approvalStatus: authUser.approvalStatus,
          mustChangePassword: authUser.mustChangePassword,
        })
        .from(authUser)
        .where(eq(authUser.id, identity.userId));
      if (!user) throw new ApiError("unauthenticated", "Sign in to continue.");
      const active = await this.chosenMembership(tx, identity);
      const onboardingRequired = await this.applications.onboardingRequired(tx, identity.userId);
      return {
        user: {
          ...user,
          approvalStatus: user.approvalStatus as MeResponse["user"]["approvalStatus"],
          onboardingRequired,
        },
        activeOrganization: active ?? null,
        joinRequest: await this.joinRequest(tx, identity.userId),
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
   * active organization (or the only one), re-checked against an active
   * membership on every request so a removed member loses access immediately.
   */
  async tenantContext(identity: RequestIdentity): Promise<TenantContext> {
    const membership = await this.database.withUser(identity.userId, async (tx) => {
      await this.assertReady(tx, identity.userId);
      return this.chosenMembership(tx, identity);
    });
    if (!membership) {
      const chose = identity.workspaceSlug || identity.activeOrganizationId;
      throw new ApiError(
        "forbidden",
        chose ? "You no longer have access to that organization." : "Choose an organization first.",
      );
    }
    return { organizationId: membership.id, userId: identity.userId, actorKind: "partner_member" };
  }

  /**
   * The organization this request acts for: the one whose subdomain it came
   * from (ADR 0012), otherwise the session's choice; only while the person is
   * an active member of it. With no choice made, someone with exactly one
   * active membership acts for it, so they are never asked to pick from a
   * list of one (for example right after onboarding).
   */
  private async chosenMembership(tx: Tx, identity: RequestIdentity): Promise<MemberOrganization | undefined> {
    if (identity.workspaceSlug) {
      return (await this.memberships(tx, identity.userId)).find((m) => m.slug === identity.workspaceSlug);
    }
    if (!identity.activeOrganizationId) {
      const memberships = await this.memberships(tx, identity.userId);
      return memberships.length === 1 ? memberships[0] : undefined;
    }
    return this.activeMembership(tx, identity.userId, identity.activeOrganizationId);
  }

  /**
   * Partner data needs an account Melp approved that no longer uses a
   * temporary password (ADR 0010) and, for an organization's admin, a
   * submitted partner application (ADR 0011) and, once Melp approved it, the
   * accepted agreement and an answer on payout details (ADR 0013). The portal shows the waiting,
   * change-password or onboarding screen before it would ask; this is the
   * API's own lock.
   */
  private async assertReady(tx: Tx, userId: string): Promise<void> {
    const [user] = await tx
      .select({ approvalStatus: authUser.approvalStatus, mustChangePassword: authUser.mustChangePassword })
      .from(authUser)
      .where(eq(authUser.id, userId));
    if (!user) throw new ApiError("unauthenticated", "Sign in to continue.");
    if (user.approvalStatus !== "approved") throw new ApiError("forbidden", "Melp hasn't approved this account yet.");
    if (user.mustChangePassword) throw new ApiError("forbidden", "Choose a new password first.");
    if (await this.applications.onboardingRequired(tx, userId))
      throw new ApiError("forbidden", "Finish partner onboarding first.");
  }

  /** The organization a same-domain sign-up asked to join, while its admin (or Melp) decides (ADR 0012). */
  private async joinRequest(tx: Tx, userId: string): Promise<MeResponse["joinRequest"]> {
    const [row] = await tx
      .select({ organizationName: organization.name })
      .from(organizationMembership)
      .innerJoin(organization, eq(organization.id, organizationMembership.organizationId))
      .where(
        and(
          eq(organizationMembership.userId, userId),
          eq(organizationMembership.status, "pending"),
          ne(organizationMembership.role, ADMIN_ROLE),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  private async memberships(tx: Tx, userId: string, organizationId?: string): Promise<MemberOrganization[]> {
    const rows = await tx
      .select({
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        role: organizationMembership.role,
      })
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

  private async activeMembership(
    tx: Tx,
    userId: string,
    organizationId: string,
  ): Promise<MemberOrganization | undefined> {
    return (await this.memberships(tx, userId, organizationId))[0];
  }
}
