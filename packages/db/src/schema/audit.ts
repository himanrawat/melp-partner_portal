/** Append-only, redacted audit facts for non-deferred partner access changes. */
import { sql } from "drizzle-orm";
import { check, pgPolicy, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authUser } from "./identity.js";
import { melpApp } from "./roles.js";
import { organization } from "./tenancy.js";
import { currentOrg, currentUser } from "./types.js";

export const auditEvent = pgTable(
  "audit_event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organization.id),
    actorUserId: uuid("actor_user_id").notNull().references(() => authUser.id),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    /** A short, non-sensitive reason code. No names, emails or payloads. */
    reasonCode: text("reason_code"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("audit_action_format", sql`${t.action} ~ '^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$'`),
    check("audit_target_type_format", sql`${t.targetType} ~ '^[a-z][a-z0-9_]*$'`),
    check("audit_reason_code_format", sql`${t.reasonCode} IS NULL OR ${t.reasonCode} ~ '^[a-z][a-z0-9_]*$'`),
    pgPolicy("audit_partner_inserts_own", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${t.organizationId} = ${currentOrg} AND ${t.actorUserId} = ${currentUser}`,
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
