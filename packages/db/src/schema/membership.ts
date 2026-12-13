/** Tables owned by the organizations module that link users to organizations. */
import { sql } from "drizzle-orm";
import { check, pgPolicy, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { authUser } from "./identity.js";
import { melpApp } from "./roles.js";
import { organization } from "./tenancy.js";
import {
  currentOrg,
  currentUser,
  isPartnerAdminOf,
  melpStaff,
  orgAllowsMembers,
  partnerMember,
  partnerSignup,
} from "./types.js";

/**
 * A user's place in a partner organization. Self sign-up creates it as
 * `pending`; Melp staff make it `active` when they accept the partner
 * (ADR 0010). A same-domain sign-up is a pending join request that the
 * organization's admin or Melp accepts (ADR 0012). Only active memberships
 * reach partner data.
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
    check("organization_membership_status_values", sql`${t.status} IN ('pending', 'active', 'removed')`),
    pgPolicy("membership_app_reads_own", { for: "select", to: melpApp, using: sql`${t.userId} = ${currentUser}` }),
    // Team reads use a session-selected tenant; the API rechecks active membership before querying.
    pgPolicy("membership_app_reads_active_team", {
      for: "select",
      to: melpApp,
      using: sql`${t.organizationId} = ${currentOrg} AND ${t.status} = 'active' AND EXISTS (
        SELECT 1 FROM auth_session s WHERE s.user_id = ${currentUser}
          AND s.active_organization_id = ${t.organizationId} AND s.expires_at > now())`,
    }),
    // Self sign-up adds only the signing-up person, as a pending partner admin.
    pgPolicy("membership_signup_inserts_own", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${partnerSignup} AND ${t.userId} = ${currentUser} AND ${t.status} = 'pending' AND ${t.role} = 'partner_admin'`,
    }),
    // A same-domain sign-up asks to join an organization that allows members, never as its admin.
    pgPolicy("membership_signup_joins", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${partnerSignup} AND ${t.userId} = ${currentUser} AND ${t.status} = 'pending'
        AND ${t.role} <> 'partner_admin'
        AND ${orgAllowsMembers(t.organizationId)}`,
    }),
    // The organization's admin sees every membership of it, join requests included.
    pgPolicy("membership_admin_reads", {
      for: "select",
      to: melpApp,
      using: sql`${partnerMember} AND ${t.organizationId} = ${currentOrg} AND ${isPartnerAdminOf(currentOrg)}`,
    }),
    // ...accepts or declines join requests and changes members' roles, but never makes or changes an admin: Melp does.
    pgPolicy("membership_admin_updates", {
      for: "update",
      to: melpApp,
      using: sql`${partnerMember} AND ${t.organizationId} = ${currentOrg} AND ${isPartnerAdminOf(currentOrg)} AND ${t.role} <> 'partner_admin'`,
      withCheck: sql`${partnerMember} AND ${t.organizationId} = ${currentOrg} AND ${isPartnerAdminOf(currentOrg)} AND ${t.role} <> 'partner_admin'`,
    }),
    // ...and adds basic users, when Melp allows the organization members.
    pgPolicy("membership_admin_adds", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${partnerMember} AND ${t.organizationId} = ${currentOrg} AND ${isPartnerAdminOf(currentOrg)}
        AND ${t.role} <> 'partner_admin' AND ${t.status} = 'active'
        AND ${orgAllowsMembers(t.organizationId)}`,
    }),
    pgPolicy("membership_staff_all", { for: "all", to: melpApp, using: melpStaff, withCheck: melpStaff }),
  ],
).enableRLS();
