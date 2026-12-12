import { sql, type SQLWrapper } from "drizzle-orm";
import { customType } from "drizzle-orm/pg-core";

/**
 * PostgreSQL `tstzrange`, kept as its text form (`["2026-01-01 00:00:00+00",)`).
 * Drizzle has no range type. Query it with a `sql` fragment, for example
 * sql`${ruleVersion.effective} @> ${eventTime}::timestamptz`.
 */
export const tstzrange = customType<{ data: string; driverData: string }>({
  dataType: () => "tstzrange",
});

/** The organization set for the current transaction (0000_prelude.sql). */
export const currentOrg = sql`app_current_org()`;

/** The signed-in user set for the current transaction (migration 0007_identity_prelude.sql). */
export const currentUser = sql`app_current_user()`;

/** The transaction acts for Melp staff (staff API, ADR 0010). */
export const melpStaff = sql`current_setting('app.actor_kind', true) = 'melp_staff'`;

/** The transaction is a person's own self sign-up (POST /sign-up, ADR 0010). */
export const partnerSignup = sql`current_setting('app.actor_kind', true) = 'partner_signup'`;

/** The transaction is a partner admin's own onboarding (ADR 0011): pending or approved, never partner data. */
export const partnerApplicant = sql`current_setting('app.actor_kind', true) = 'partner_applicant'`;

/** The transaction acts for an active member on an organization-scoped request. */
export const partnerMember = sql`current_setting('app.actor_kind', true) = 'partner_member'`;

/**
 * The signed-in user is an active partner admin of `org` (migration
 * 0019_partner_members_prelude.sql). A SECURITY DEFINER function, so a policy
 * on organization_membership can ask it without recursing into itself.
 */
export const isPartnerAdminOf = (org: SQLWrapper) => sql`app_is_partner_admin(${org})`;

/** Melp allows `org` more than its first member (migration 0019; avoids policy recursion through organization). */
export const orgAllowsMembers = (org: SQLWrapper) => sql`app_org_allows_members(${org})`;
