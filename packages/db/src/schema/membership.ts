/** Tables owned by the organizations module that link users to organizations. */
import { sql } from "drizzle-orm";
import { check, pgPolicy, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { authUser } from "./identity.js";
import { melpApp } from "./roles.js";
import { organization } from "./tenancy.js";
import { currentOrg, currentUser } from "./types.js";

/**
 * A user's place in a partner organization. Created by a Melp admin (later,
 * through the external admin app) or the dev seed command; the API only reads it.
 */
export const organizationMembership = pgTable(
  "organization_membership",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("organization_membership_org_user").on(t.organizationId, t.userId),
    check(
      "organization_membership_role_values",
      sql`${t.role} IN ('partner_admin', 'partner_sales', 'partner_finance', 'partner_marketing')`,
    ),
    check("organization_membership_status_values", sql`${t.status} IN ('active', 'removed')`),
    pgPolicy("membership_app_reads_own", { for: "select", to: melpApp, using: sql`${t.userId} = ${currentUser}` }),
    // Team reads use a session-selected tenant; the API rechecks active membership before querying.
    pgPolicy("membership_app_reads_active_team", { for: "select", to: melpApp,
      using: sql`${t.organizationId} = ${currentOrg} AND ${t.status} = 'active' AND EXISTS (
        SELECT 1 FROM auth_session s WHERE s.user_id = ${currentUser}
          AND s.active_organization_id = ${t.organizationId} AND s.expires_at > now())` }),
  ],
).enableRLS();
