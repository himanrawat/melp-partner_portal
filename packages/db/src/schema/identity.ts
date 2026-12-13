/**
 * Tables owned by the identity module: Better Auth's four models (user,
 * session, account, verification), renamed and given UUID ids (ADR 0008).
 * Property names are Better Auth's field names; the Drizzle adapter maps them.
 *
 * Only melp_auth (Better Auth's own pool) reads and writes these tables; it
 * can reach nothing else. melp_app sees the signed-in user's own rows through
 * the policies below. Grants and FORCE RLS are hand-written in
 * migrations/0009_identity_security.sql.
 */
import { sql } from "drizzle-orm";
import { boolean, check, index, pgPolicy, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { melpApp, melpAuth } from "./roles.js";
import { organization } from "./tenancy.js";
import { currentOrg, currentUser, isPartnerAdminOf } from "./types.js";

const authFullAccess = pgPolicy("auth_full_access", {
  for: "all",
  to: melpAuth,
  using: sql`true`,
  withCheck: sql`true`,
});

export const authUser = pgTable(
  "auth_user",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    /** Set by Melp staff (ADR 0010): only an approved account reaches partner data. */
    approvalStatus: text("approval_status").notNull().default("pending"),
    /** True while the person signs in with a temporary password Melp or their admin issued (ADR 0010). */
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("auth_user_approval_status_values", sql`${t.approvalStatus} IN ('pending', 'approved', 'rejected')`),
    authFullAccess,
    pgPolicy("auth_user_app_reads_self", { for: "select", to: melpApp, using: sql`${t.id} = ${currentUser}` }),
    pgPolicy("auth_user_app_reads_active_team", {
      for: "select",
      to: melpApp,
      using: sql`${t.id} IN (SELECT m.user_id FROM organization_membership m
        WHERE m.organization_id = ${currentOrg} AND m.status = 'active')`,
    }),
    // An organization's admin sees the people asking to join it (ADR 0012).
    pgPolicy("auth_user_app_admin_reads_requests", {
      for: "select",
      to: melpApp,
      using: sql`${isPartnerAdminOf(currentOrg)} AND ${t.id} IN (SELECT m.user_id FROM organization_membership m
        WHERE m.organization_id = ${currentOrg} AND m.status = 'pending')`,
    }),
  ],
).enableRLS();

export const authSession = pgTable(
  "auth_session",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    token: text("token").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    /** The partner account this session acts for; chosen through PUT /me/active-organization. */
    activeOrganizationId: uuid("active_organization_id").references(() => organization.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("auth_session_user_id_idx").on(t.userId),
    authFullAccess,
    pgPolicy("auth_session_app_reads_own", { for: "select", to: melpApp, using: sql`${t.userId} = ${currentUser}` }),
    pgPolicy("auth_session_app_updates_own", {
      for: "update",
      to: melpApp,
      using: sql`${t.userId} = ${currentUser}`,
      withCheck: sql`${t.userId} = ${currentUser}`,
    }),
  ],
).enableRLS();

/** Better Auth's "account": one row per sign-in method. Email + password uses provider "credential". */
export const identityLink = pgTable(
  "identity_link",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("identity_link_user_id_idx").on(t.userId), authFullAccess],
).enableRLS();

export const authVerification = pgTable(
  "auth_verification",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("auth_verification_identifier_idx").on(t.identifier), authFullAccess],
).enableRLS();
