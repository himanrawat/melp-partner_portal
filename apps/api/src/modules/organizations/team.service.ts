import { Injectable } from "@nestjs/common";
import {
  TeamResponseSchema,
  type AddMemberRequest,
  type AddMemberResponse,
  type BasicRole,
  type TeamResponse,
} from "@melp/contracts";
import { schema } from "@melp/db";
import { and, asc, eq, ne } from "drizzle-orm";
import { AuthAccounts } from "../../platform/auth/auth-accounts.js";
import type { RequestIdentity } from "../../platform/auth/identity.js";
import { newTemporaryPassword } from "../../platform/auth/temporary-password.js";
import { Database, type Tx } from "../../platform/database/database.js";
import type { TenantContext } from "../../platform/database/tenant-context.js";
import { ApiError } from "../../platform/errors/api-error.js";
import { companyDomainOf } from "../access/access.public.js";
import { AuditWriter } from "../audit/audit.public.js";
import { IdentityService } from "../identity/identity.public.js";

const { organization, organizationMembership, permissionGrant } = schema;
const ADMIN_ROLE = "partner_admin";

const membersNotAllowed = () =>
  new ApiError("conflict", "Melp hasn't allowed this organization more members. Contact Melp.");
const noJoinRequest = () => new ApiError("not_found", "There is no such join request.");
const noBasicMember = () => new ApiError("not_found", "There is no such member, or Melp manages their role.");
const emailProblem = (message: string) => new ApiError("conflict", message, [{ path: "email", message }]);

type Organization = Readonly<{ allowMembers: boolean; emailDomain: string | null }>;

/**
 * The active organization's team (ADR 0012): members, and for its partner
 * admin the join requests from the company's email domain, members added
 * with a temporary password, and basic roles. Row-level security enforces
 * the same limits: only an active admin manages, and never an admin.
 * Every change writes one audit event in the same transaction, with the
 * membership's role and status before and after; never the temporary password.
 */
@Injectable()
export class TeamService {
  constructor(
    private readonly database: Database,
    private readonly identity: IdentityService,
    private readonly accounts: AuthAccounts,
    private readonly audit: AuditWriter,
  ) {}

  async list(identity: RequestIdentity): Promise<TeamResponse> {
    const ctx = await this.identity.tenantContext(identity);
    return this.database.withTenant(ctx, async (tx) => {
      if (!(await this.can(tx, ctx, "team.read"))) throw new ApiError("forbidden", "Your role cannot view the team.");
      return this.team(tx, ctx);
    });
  }

  /** A basic user from the organization's email domain, with a temporary password returned once. */
  async addMember(identity: RequestIdentity, input: AddMemberRequest): Promise<AddMemberResponse> {
    const ctx = await this.managerContext(identity);
    const org = await this.database.withTenant(ctx, (tx) => this.organizationOf(tx, ctx));
    if (!org.allowMembers) throw membersNotAllowed();
    if (companyDomainOf(input.email) !== org.emailDomain) {
      throw emailProblem(
        org.emailDomain === null
          ? "Use a personal email address: this organization has no company domain."
          : `Use an email address at ${org.emailDomain}.`,
      );
    }
    if (await this.accounts.userIdByEmail(input.email))
      throw emailProblem("An account with this email already exists.");

    const temporaryPassword = newTemporaryPassword();
    const userId = await this.accounts.createCredentialUser({
      ...input,
      password: temporaryPassword,
      approvalStatus: "approved",
      mustChangePassword: true,
    });
    try {
      const team = await this.database.withTenant(ctx, async (tx) => {
        const [added] = await tx
          .insert(organizationMembership)
          .values({ organizationId: ctx.organizationId, userId, role: input.role, status: "active" })
          .returning({ id: organizationMembership.id });
        await this.audit.write(tx, ctx, {
          action: "member.added",
          targetType: "membership",
          targetId: added!.id,
          change: { roleAfter: input.role, statusAfter: "active" },
        });
        return this.team(tx, ctx);
      });
      return { team, temporaryPassword };
    } catch (error) {
      // Without the membership the account would belong nowhere: remove it so the email can be used again.
      await this.accounts.deleteUser(userId);
      throw error;
    }
  }

  async changeRole(identity: RequestIdentity, membershipId: string, role: BasicRole): Promise<TeamResponse> {
    const ctx = await this.managerContext(identity);
    return this.database.withTenant(ctx, async (tx) => {
      const before = await this.lockedMembership(tx, ctx, membershipId, "active");
      if (!before) throw noBasicMember();
      // Saving the same role changes nothing, so it is not audited.
      if (before.role !== role) {
        await tx.update(organizationMembership).set({ role }).where(eq(organizationMembership.id, membershipId));
        await this.audit.write(tx, ctx, {
          action: "member.role_changed",
          targetType: "membership",
          targetId: membershipId,
          change: { roleBefore: before.role, roleAfter: role },
        });
      }
      return this.team(tx, ctx);
    });
  }

  /** Approves the person and adds them with the role the admin chose. */
  async acceptJoinRequest(identity: RequestIdentity, membershipId: string, role: BasicRole): Promise<TeamResponse> {
    const ctx = await this.managerContext(identity);
    const userId = await this.database.withTenant(ctx, async (tx) => {
      if (!(await this.organizationOf(tx, ctx)).allowMembers) throw membersNotAllowed();
      return this.joinRequester(tx, ctx, membershipId);
    });
    // Approval first: if the membership update then fails, the request stays pending and can be accepted again.
    await this.accounts.setApproval(userId, "approved");
    return this.database.withTenant(ctx, async (tx) => {
      const before = await this.lockedMembership(tx, ctx, membershipId, "pending");
      // Already decided by someone else in the meantime: nothing changes here.
      if (before) {
        await tx
          .update(organizationMembership)
          .set({ status: "active", role })
          .where(eq(organizationMembership.id, membershipId));
        await this.audit.write(tx, ctx, {
          action: "join_request.accepted",
          targetType: "membership",
          targetId: membershipId,
          change: { roleBefore: before.role, roleAfter: role, statusBefore: "pending", statusAfter: "active" },
        });
      }
      return this.team(tx, ctx);
    });
  }

  /** Closes the person's account, as Melp's decline does: signed out everywhere and refused at sign-in. */
  async declineJoinRequest(identity: RequestIdentity, membershipId: string): Promise<TeamResponse> {
    const ctx = await this.managerContext(identity);
    const userId = await this.database.withTenant(ctx, (tx) => this.joinRequester(tx, ctx, membershipId));
    await this.accounts.setApproval(userId, "rejected");
    await this.accounts.endSessions(userId);
    return this.database.withTenant(ctx, async (tx) => {
      const before = await this.lockedMembership(tx, ctx, membershipId, "pending");
      if (before) {
        await tx
          .update(organizationMembership)
          .set({ status: "removed" })
          .where(eq(organizationMembership.id, membershipId));
        await this.audit.write(tx, ctx, {
          action: "join_request.declined",
          targetType: "membership",
          targetId: membershipId,
          change: { statusBefore: "pending", statusAfter: "removed" },
        });
      }
      return this.team(tx, ctx);
    });
  }

  private async managerContext(identity: RequestIdentity): Promise<TenantContext> {
    const ctx = await this.identity.tenantContext(identity);
    const allowed = await this.database.withTenant(ctx, (tx) => this.can(tx, ctx, "team.manage"));
    if (!allowed) throw new ApiError("forbidden", "Only your organization's admin can manage the team.");
    return ctx;
  }

  /** Whether the caller's active role in this organization holds the permission. */
  private async can(tx: Tx, ctx: TenantContext, permission: string): Promise<boolean> {
    const [grant] = await tx
      .select({ permission: permissionGrant.permission })
      .from(organizationMembership)
      .innerJoin(permissionGrant, eq(permissionGrant.roleName, organizationMembership.role))
      .where(
        and(
          eq(organizationMembership.organizationId, ctx.organizationId),
          eq(organizationMembership.userId, ctx.userId),
          eq(organizationMembership.status, "active"),
          eq(permissionGrant.permission, permission),
        ),
      );
    return grant !== undefined;
  }

  private async organizationOf(tx: Tx, ctx: TenantContext): Promise<Organization> {
    const [row] = await tx
      .select({ allowMembers: organization.allowMembers, emailDomain: organization.emailDomain })
      .from(organization)
      .where(eq(organization.id, ctx.organizationId));
    if (!row) throw new ApiError("forbidden", "You no longer have access to that organization.");
    return row;
  }

  /** A non-admin membership of this organization in the given status, locked until the transaction ends. */
  private async lockedMembership(
    tx: Tx,
    ctx: TenantContext,
    membershipId: string,
    status: "active" | "pending",
  ): Promise<{ role: string } | undefined> {
    const [row] = await tx
      .select({ role: organizationMembership.role })
      .from(organizationMembership)
      .where(
        and(
          eq(organizationMembership.id, membershipId),
          eq(organizationMembership.organizationId, ctx.organizationId),
          eq(organizationMembership.status, status),
          ne(organizationMembership.role, ADMIN_ROLE),
        ),
      )
      .for("update");
    return row;
  }

  /** The user behind a pending join request of this organization; 404 otherwise. */
  private async joinRequester(tx: Tx, ctx: TenantContext, membershipId: string): Promise<string> {
    const [row] = await tx
      .select({ userId: organizationMembership.userId })
      .from(organizationMembership)
      .where(
        and(
          eq(organizationMembership.id, membershipId),
          eq(organizationMembership.organizationId, ctx.organizationId),
          eq(organizationMembership.status, "pending"),
          ne(organizationMembership.role, ADMIN_ROLE),
        ),
      );
    if (!row) throw noJoinRequest();
    return row.userId;
  }

  private async team(tx: Tx, ctx: TenantContext): Promise<TeamResponse> {
    const rows = await tx
      .select({
        id: organizationMembership.id,
        userId: organizationMembership.userId,
        role: organizationMembership.role,
        status: organizationMembership.status,
        at: organizationMembership.createdAt,
      })
      .from(organizationMembership)
      .where(eq(organizationMembership.organizationId, ctx.organizationId))
      .orderBy(asc(organizationMembership.createdAt), asc(organizationMembership.id));
    // Pending rows are visible only to the organization's admin (policy membership_admin_reads), not a new partner's own request.
    const active = rows.filter((row) => row.status === "active");
    const pending = rows.filter((row) => row.status === "pending" && row.role !== ADMIN_ROLE);
    const profiles = await this.identity.memberProfiles(
      tx,
      [...active, ...pending].map((row) => row.userId),
    );
    const byId = new Map(profiles.map((profile) => [profile.id, profile]));
    const profileOf = (userId: string) => {
      const profile = byId.get(userId);
      if (!profile) throw new Error("Team member profile is unavailable");
      return profile;
    };
    const org = await this.organizationOf(tx, ctx);
    return TeamResponseSchema.parse({
      members: active.map((row) => {
        const { name, email } = profileOf(row.userId);
        return { id: row.id, userId: row.userId, role: row.role, name, email, joinedAt: row.at.toISOString() };
      }),
      joinRequests: pending.map((row) => {
        const { name, email } = profileOf(row.userId);
        return { id: row.id, userId: row.userId, name, email, requestedAt: row.at.toISOString() };
      }),
      allowMembers: org.allowMembers,
      refreshedAt: new Date().toISOString(),
    });
  }
}
