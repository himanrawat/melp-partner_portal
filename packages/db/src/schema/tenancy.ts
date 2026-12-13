/** Tables owned by the organizations module (and its sample tenant table). */
import { sql } from "drizzle-orm";
import { boolean, check, pgPolicy, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { melpApp } from "./roles.js";
import { currentOrg, currentUser, melpStaff, partnerSignup } from "./types.js";

export const organization = pgTable(
  "organization",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /**
     * The work-email domain this organization owns (lower case, e.g. "abc.com"):
     * one domain, one workspace. Null for organizations of people on public
     * email domains, which are never grouped (docs/PARTNER_ACCESS_PLAN.md).
     */
    emailDomain: text("email_domain").unique(),
    /**
     * The organization's subdomain label (`abc` in abc.melppartner.com): unique,
     * made from its name when it is created (docs/PARTNER_ACCESS_PLAN.md, Phase 3).
     */
    // Empty on insert: the organization_assign_slug trigger (migration 0021) picks a free one.
    slug: text("slug").notNull().unique().default(""),
    /** Whether Melp allows this organization more than its first member. */
    allowMembers: boolean("allow_members").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // A DNS label: lower-case letters, digits and inner hyphens, at most 63 characters.
    check("organization_slug_format", sql`${t.slug} ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'`),
    pgPolicy("organization_reads_self", { for: "select", using: sql`${t.id} = ${currentOrg}` }),
    // Lets a signed-in user list the partner accounts they belong to (GET /me/organizations),
    // and name the one a join request waits on.
    pgPolicy("organization_app_reads_member_orgs", {
      for: "select",
      to: melpApp,
      using: sql`${t.id} IN (SELECT m.organization_id FROM organization_membership m
        WHERE m.user_id = ${currentUser} AND m.status IN ('pending', 'active'))`,
    }),
    // A same-domain sign-up joins an organization that allows members (Phase 3); it never sees closed ones.
    pgPolicy("organization_signup_reads_open", {
      for: "select",
      to: melpApp,
      using: sql`${partnerSignup} AND ${t.allowMembers} = true`,
    }),
    // Self sign-up (POST /sign-up) creates its own organization; it never reads others.
    // ...and cannot allow itself more members: only Melp decides that.
    pgPolicy("organization_signup_inserts", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${partnerSignup} AND ${t.allowMembers} = false`,
    }),
    // Melp staff review and change any organization (staff API, ADR 0010).
    pgPolicy("organization_staff_all", { for: "all", to: melpApp, using: melpStaff, withCheck: melpStaff }),
  ],
).enableRLS();

/**
 * Representative partner-owned table used by the acceptance tests. The deals
 * module replaces it with the real `deal_registration` design in Phase 1.
 */
export const dealRegistration = pgTable(
  "deal_registration",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    customerName: text("customer_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    pgPolicy("tenant_isolation", {
      for: "all",
      using: sql`${t.organizationId} = ${currentOrg}`,
      withCheck: sql`${t.organizationId} = ${currentOrg}`,
    }),
  ],
).enableRLS();
