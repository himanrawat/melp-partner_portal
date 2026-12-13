/** Append-only, redacted audit facts for non-deferred partner access changes. */
import { sql } from "drizzle-orm";
import { check, pgPolicy, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authUser } from "./identity.js";
import { melpApp } from "./roles.js";
import { organization } from "./tenancy.js";
import { currentOrg, currentUser, melpStaff, partnerApplicant, partnerMember } from "./types.js";

export const auditEvent = pgTable(
  "audit_event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Null only for a staff action on no organization, such as a program-wide commercial rule. */
    organizationId: uuid("organization_id").references(() => organization.id),
    actorUserId: uuid("actor_user_id").references(() => authUser.id),
    actorKind: text("actor_kind").notNull().default("partner"),
    /** The staff member the admin app named for a staff_token action (its X-Melp-Staff-Actor header). */
    staffActorId: uuid("staff_actor_id"),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    /** A short, non-sensitive reason code. No names, emails or payloads. */
    reasonCode: text("reason_code"),
    /** A membership's role and status before and after the change: codes such as `partner_sales` or `pending`. */
    roleBefore: text("role_before"),
    roleAfter: text("role_after"),
    statusBefore: text("status_before"),
    statusAfter: text("status_after"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("audit_action_format", sql`${t.action} ~ '^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$'`),
    check("audit_target_type_format", sql`${t.targetType} ~ '^[a-z][a-z0-9_]*$'`),
    check("audit_reason_code_format", sql`${t.reasonCode} IS NULL OR ${t.reasonCode} ~ '^[a-z][a-z0-9_]*$'`),
    check(
      "audit_change_format",
      sql`(${t.roleBefore} IS NULL OR ${t.roleBefore} ~ '^[a-z][a-z0-9_]*$')
        AND (${t.roleAfter} IS NULL OR ${t.roleAfter} ~ '^[a-z][a-z0-9_]*$')
        AND (${t.statusBefore} IS NULL OR ${t.statusBefore} ~ '^[a-z][a-z0-9_]*$')
        AND (${t.statusAfter} IS NULL OR ${t.statusAfter} ~ '^[a-z][a-z0-9_]*$')`,
    ),
    check("audit_organization_unless_staff", sql`${t.organizationId} IS NOT NULL OR ${t.actorKind} = 'staff_token'`),
    check("audit_staff_actor_only_for_staff", sql`${t.staffActorId} IS NULL OR ${t.actorKind} = 'staff_token'`),
    check(
      "audit_actor_consistent",
      sql`(${t.actorKind} = 'partner' AND ${t.actorUserId} IS NOT NULL) OR (${t.actorKind} = 'staff_token' AND ${t.actorUserId} IS NULL)`,
    ),
    pgPolicy("audit_partner_inserts_own", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${t.organizationId} = ${currentOrg} AND ${t.actorUserId} = ${currentUser} AND ${t.actorKind} = 'partner' AND (${partnerApplicant} OR ${partnerMember})`,
    }),
    pgPolicy("audit_staff_inserts", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${melpStaff} AND ${t.actorKind} = 'staff_token' AND ${t.actorUserId} IS NULL`,
    }),
    pgPolicy("audit_partner_admin_reads_own", {
      for: "select",
      to: melpApp,
      using: sql`${t.organizationId} = ${currentOrg} AND EXISTS (
        SELECT 1 FROM organization_membership m
        WHERE m.organization_id = ${t.organizationId} AND m.user_id = ${currentUser}
          AND m.status = 'active' AND EXISTS (
            SELECT 1 FROM permission_grant p WHERE p.role_name = m.role AND p.permission = 'audit.read'))`,
    }),
  ],
).enableRLS();
