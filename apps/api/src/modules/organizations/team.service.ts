import { Injectable } from "@nestjs/common";
import { type TeamResponse, TeamResponseSchema } from "@melp/contracts/draft";
import { schema } from "@melp/db";
import { and, asc, eq } from "drizzle-orm";
import type { RequestIdentity } from "../../platform/auth/identity.js";
import { Database } from "../../platform/database/database.js";
import { ApiError } from "../../platform/errors/api-error.js";
import { IdentityService } from "../identity/identity.public.js";

const { organizationMembership, permissionGrant } = schema;

@Injectable()
export class TeamService {
  constructor(private readonly database: Database, private readonly identity: IdentityService) {}

  async list(identity: RequestIdentity): Promise<TeamResponse> {
    const ctx = await this.identity.tenantContext(identity);
    return this.database.withTenant(ctx, async (tx) => {
      const [grant] = await tx.select({ permission: permissionGrant.permission }).from(organizationMembership)
        .innerJoin(permissionGrant, eq(permissionGrant.roleName, organizationMembership.role))
        .where(and(eq(organizationMembership.organizationId, ctx.organizationId),
          eq(organizationMembership.userId, ctx.userId), eq(organizationMembership.status, "active"),
          eq(permissionGrant.permission, "team.read")));
      if (!grant) throw new ApiError("forbidden", "Your role cannot view the team.");

      const rows = await tx.select({
        id: organizationMembership.id,
        userId: organizationMembership.userId,
        role: organizationMembership.role,
        joinedAt: organizationMembership.createdAt,
      }).from(organizationMembership)
        .where(and(eq(organizationMembership.organizationId, ctx.organizationId),
          eq(organizationMembership.status, "active")))
        .orderBy(asc(organizationMembership.createdAt), asc(organizationMembership.id));
      const profiles = await this.identity.memberProfiles(tx, rows.map((row) => row.userId));
      const byId = new Map(profiles.map((profile) => [profile.id, profile]));
      const members = rows.map((row) => {
        const profile = byId.get(row.userId);
        if (!profile) throw new Error("Active team member profile is unavailable");
        return { ...row, name: profile.name, email: profile.email, joinedAt: row.joinedAt.toISOString() };
      });

      // Invitations are deferred by ADR 0008; no invitation table exists yet.
      return TeamResponseSchema.parse({
        members,
        invitations: [],
        refreshedAt: new Date().toISOString(),
      });
    });
  }
}
