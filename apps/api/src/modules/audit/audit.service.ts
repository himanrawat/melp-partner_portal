import { Injectable } from "@nestjs/common";
import { AuditEventsResponseSchema, type AuditEventsResponse } from "@melp/contracts";
import { schema } from "@melp/db";
import { and, desc, eq } from "drizzle-orm";
import type { RequestIdentity } from "../../platform/auth/identity.js";
import { Database, type Tx } from "../../platform/database/database.js";
import type { TenantContext } from "../../platform/database/tenant-context.js";
import { ApiError } from "../../platform/errors/api-error.js";
import { IdentityService } from "../identity/identity.public.js";

const { auditEvent, organizationMembership, permissionGrant } = schema;
const CODE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const TARGET = /^[a-z][a-z0-9_]*$/;

/** A membership's role and status before and after a change; codes only, never names or emails. */
export type AuditChange = Readonly<{
  roleBefore?: string;
  roleAfter?: string;
  statusBefore?: string;
  statusAfter?: string;
}>;

/** Throws unless every value of the change is a short code. */
function checkChange(change: AuditChange | undefined): void {
  const values = Object.values(change ?? {}).filter((value) => value !== undefined);
  if (!values.every((value) => TARGET.test(value))) throw new Error("Invalid audit change code");
}

/** Writes one redacted access fact in the caller's existing transaction. */
@Injectable()
export class AuditWriter {
  async write(
    tx: Tx,
    ctx: TenantContext,
    fact: {
      action: string;
      targetType: string;
      targetId: string;
      reasonCode?: string;
      change?: AuditChange;
    },
  ): Promise<void> {
    if (
      !CODE.test(fact.action) ||
      !TARGET.test(fact.targetType) ||
      (fact.reasonCode !== undefined && !TARGET.test(fact.reasonCode))
    ) {
      throw new Error("Invalid audit code");
    }
    checkChange(fact.change);
    await tx.insert(auditEvent).values({
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: fact.action,
      targetType: fact.targetType,
      targetId: fact.targetId,
      reasonCode: fact.reasonCode,
      ...fact.change,
    });
  }

  /**
   * A staff API action. The shared token alone does not identify a person;
   * writes that need one (deal decisions, rules) pass the staff member the
   * admin app named. Program and track rules belong to no organization.
   */
  async writeStaff(
    tx: Tx,
    fact: {
      organizationId: string | null;
      action: string;
      targetType: string;
      targetId: string;
      staffActorId?: string;
      reasonCode?: string;
    },
  ): Promise<void> {
    if (
      !CODE.test(fact.action) ||
      !TARGET.test(fact.targetType) ||
      (fact.reasonCode !== undefined && !TARGET.test(fact.reasonCode))
    ) {
      throw new Error("Invalid audit code");
    }
    await tx.insert(auditEvent).values({ ...fact, actorKind: "staff_token", actorUserId: null });
  }
}

@Injectable()
export class AuditService {
  constructor(
    private readonly database: Database,
    private readonly identity: IdentityService,
  ) {}

  async list(identity: RequestIdentity): Promise<AuditEventsResponse> {
    const ctx = await this.identity.tenantContext(identity);
    return this.database.withTenant(ctx, async (tx) => {
      const [grant] = await tx
        .select({ permission: permissionGrant.permission })
        .from(organizationMembership)
        .innerJoin(permissionGrant, eq(permissionGrant.roleName, organizationMembership.role))
        .where(
          and(
            eq(organizationMembership.organizationId, ctx.organizationId),
            eq(organizationMembership.userId, ctx.userId),
            eq(organizationMembership.status, "active"),
            eq(permissionGrant.permission, "audit.read"),
          ),
        );
      if (!grant) throw new ApiError("forbidden", "Your role cannot view audit events.");
      const rows = await tx
        .select()
        .from(auditEvent)
        .where(eq(auditEvent.organizationId, ctx.organizationId))
        .orderBy(desc(auditEvent.occurredAt), desc(auditEvent.id))
        .limit(50);
      return AuditEventsResponseSchema.parse({
        events: rows.map((r) => ({ ...r, occurredAt: r.occurredAt.toISOString() })),
      });
    });
  }
}
