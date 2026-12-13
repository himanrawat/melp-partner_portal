/**
 * Tables owned by the onboarding module: the partner application a new
 * organization's admin fills in after sign-up (ADR 0011), and the partner
 * agreement and payout details asked for once Melp approves it (ADR 0013).
 */
import { sql } from "drizzle-orm";
import { check, jsonb, pgPolicy, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authUser } from "./identity.js";
import { melpApp, melpNotify } from "./roles.js";
import { organization } from "./tenancy.js";
import { currentOrg, currentUser, melpStaff, partnerApplicant, partnerMember, partnerSignup } from "./types.js";

/**
 * The signed-in person is a partner admin of the row's organization, pending
 * (waiting for Melp) or active. Membership rows are readable by their own
 * user (membership_app_reads_own), so this needs no other context.
 */
const isApplicant = (organizationId: unknown) => sql`EXISTS (
  SELECT 1 FROM organization_membership m
  WHERE m.organization_id = ${organizationId} AND m.user_id = ${currentUser}
    AND m.status IN ('pending', 'active') AND m.role = 'partner_admin')`;

/** The signed-in person is an active admin of the organization: Melp accepted (or created) it. */
const isAcceptedAdmin = (organizationId: unknown) => sql`EXISTS (
  SELECT 1 FROM organization_membership m
  WHERE m.organization_id = ${organizationId} AND m.user_id = ${currentUser}
    AND m.status = 'active' AND m.role = 'partner_admin')`;

/**
 * One application per organization. Created as a draft (prefilled with the
 * work email and company) when the organization is; the admin edits it and
 * submits it; Melp's acceptance of the partner approves it.
 *  - draft: saved answers, any subset, not yet validated
 *  - submitted: complete answers, waiting for Melp
 *  - approved: submitted and the partner accepted. Melp's acceptance approves
 *    a submitted application; an application submitted after acceptance is
 *    approved as it is submitted.
 */
export const partnerApplication = pgTable(
  "partner_application",
  {
    organizationId: uuid("organization_id")
      .primaryKey()
      .references(() => organization.id),
    status: text("status").notNull().default("draft"),
    /** ApplicationDraft (contracts draft/onboarding.ts): what the admin has typed so far. */
    draft: jsonb("draft").notNull().default({}),
    /** ApplicationAnswers, set on submission. */
    answers: jsonb("answers"),
    track: text("track"),
    savedAt: timestamp("saved_at", { withTimezone: true }).notNull().defaultNow(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    submittedBy: uuid("submitted_by").references(() => authUser.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("partner_application_status_values", sql`${t.status} IN ('draft', 'submitted', 'approved')`),
    // Complete answers, and the track they chose, exist exactly when the application was submitted.
    check("partner_application_answers_when_submitted", sql`(${t.status} = 'draft') = (${t.answers} IS NULL)`),
    check("partner_application_track_when_submitted", sql`(${t.status} = 'draft') = (${t.track} IS NULL)`),
    // The notifications consumers find the approved partners a program or track rule change concerns.
    pgPolicy("application_notify_reads_approved", {
      for: "select",
      to: melpNotify,
      using: sql`${t.status} = 'approved'`,
    }),
    // GET /me and the access check read whether the person's own organization still needs onboarding.
    pgPolicy("application_admin_reads", { for: "select", to: melpApp, using: isApplicant(t.organizationId) }),
    // Members of an active organization read its onboarding progress (Settings › Partner setup).
    pgPolicy("application_member_reads", {
      for: "select",
      to: melpApp,
      using: sql`${partnerMember} AND ${t.organizationId} = ${currentOrg}`,
    }),
    // Only the admin's own onboarding transaction, for its own organization, writes answers.
    pgPolicy("application_applicant_inserts", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${partnerApplicant} AND ${t.organizationId} = ${currentOrg} AND ${isApplicant(t.organizationId)} AND ${t.status} = 'draft'`,
    }),
    // ...and only while it is a draft: a submitted application no longer changes.
    pgPolicy("application_applicant_updates", {
      for: "update",
      to: melpApp,
      using: sql`${partnerApplicant} AND ${t.organizationId} = ${currentOrg} AND ${isApplicant(t.organizationId)} AND ${t.status} = 'draft'`,
      withCheck: sql`${partnerApplicant} AND ${t.organizationId} = ${currentOrg} AND ${isApplicant(t.organizationId)}
        AND (${t.status} IN ('draft', 'submitted') OR (${t.status} = 'approved' AND ${isAcceptedAdmin(t.organizationId)}))`,
    }),
    // Self sign-up creates its organization's draft, after its own pending membership.
    pgPolicy("application_signup_inserts", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${partnerSignup} AND ${t.status} = 'draft' AND ${isApplicant(t.organizationId)}`,
    }),
    // Melp staff create, read and approve applications (staff API).
    pgPolicy("application_staff_all", { for: "all", to: melpApp, using: melpStaff, withCheck: melpStaff }),
  ],
).enableRLS();

/** The person acting is an active admin or finance member of the organization: who sees and sends payout details. */
const isPayoutManager = (organizationId: unknown) => sql`EXISTS (
  SELECT 1 FROM organization_membership m
  WHERE m.organization_id = ${organizationId} AND m.user_id = ${currentUser}
    AND m.status = 'active' AND m.role IN ('partner_admin', 'partner_finance'))`;

/** A partner's own onboarding or organization-scoped transaction, for the row's organization. */
const ownPartnerTransaction = (organizationId: unknown) =>
  sql`(${partnerApplicant} OR ${partnerMember}) AND ${organizationId} = ${currentOrg}`;

/**
 * The partner agreement as the organization's admin accepted it, after Melp
 * approved the application (ADR 0013). One per organization; it never changes.
 */
export const partnerAgreement = pgTable(
  "partner_agreement",
  {
    organizationId: uuid("organization_id")
      .primaryKey()
      .references(() => organization.id),
    /** The agreement version accepted (configuration, PARTNER_AGREEMENT_VERSION). */
    version: text("version").notNull(),
    legalName: text("legal_name").notNull(),
    address: text("address").notNull(),
    city: text("city").notNull(),
    postalCode: text("postal_code").notNull(),
    signerName: text("signer_name").notNull(),
    signerTitle: text("signer_title").notNull(),
    acceptedBy: uuid("accepted_by").references(() => authUser.id, { onDelete: "set null" }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Every active member reads it (Settings › Workspace); the accepted admin always reads their own (GET /me's gate).
    pgPolicy("agreement_member_reads", {
      for: "select",
      to: melpApp,
      using: sql`(${partnerMember} AND ${t.organizationId} = ${currentOrg}) OR ${isAcceptedAdmin(t.organizationId)}`,
    }),
    // Only the accepted admin, in their own onboarding transaction, accepts it.
    pgPolicy("agreement_admin_accepts", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${partnerApplicant} AND ${t.organizationId} = ${currentOrg} AND ${isAcceptedAdmin(t.organizationId)}`,
    }),
    pgPolicy("agreement_staff_all", { for: "all", to: melpApp, using: melpStaff, withCheck: melpStaff }),
  ],
).enableRLS();

/**
 * Where Melp pays the partner (ADR 0013). `deferred`: the admin chose "Add
 * later" during onboarding, so no details yet. Partners send details
 * (`in_review`); only Melp verifies or rejects them.
 */
export const partnerPayout = pgTable(
  "partner_payout",
  {
    organizationId: uuid("organization_id")
      .primaryKey()
      .references(() => organization.id),
    status: text("status").notNull(),
    taxId: text("tax_id"),
    accountHolder: text("account_holder"),
    /** IBAN or account number. */
    account: text("account"),
    /** SWIFT/BIC or local routing code. */
    bankCode: text("bank_code"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    submittedBy: uuid("submitted_by").references(() => authUser.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    /** Why Melp rejected the details, shown to the partner. */
    reason: text("reason"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("partner_payout_status_values", sql`${t.status} IN ('deferred', 'in_review', 'verified', 'rejected')`),
    // Details exist exactly when they were sent.
    check(
      "partner_payout_details_when_sent",
      sql`(${t.status} = 'deferred') = (${t.account} IS NULL)
      AND (${t.account} IS NULL) = (${t.taxId} IS NULL) AND (${t.account} IS NULL) = (${t.accountHolder} IS NULL)
      AND (${t.account} IS NULL) = (${t.bankCode} IS NULL)`,
    ),
    check("partner_payout_reason_when_rejected", sql`(${t.status} = 'rejected') = (${t.reason} IS NOT NULL)`),
    // Admins and finance members read, send and change their organization's details, never as verified or rejected.
    // Read through the person's own admin or finance membership, with or without an organization chosen (GET /me's gate).
    pgPolicy("payout_manager_reads", {
      for: "select",
      to: melpApp,
      using: sql`(${partnerApplicant} OR ${partnerMember}) AND ${isPayoutManager(t.organizationId)}`,
    }),
    pgPolicy("payout_manager_inserts", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${ownPartnerTransaction(t.organizationId)} AND ${isPayoutManager(t.organizationId)} AND ${t.status} IN ('deferred', 'in_review')`,
    }),
    pgPolicy("payout_manager_updates", {
      for: "update",
      to: melpApp,
      using: sql`${ownPartnerTransaction(t.organizationId)} AND ${isPayoutManager(t.organizationId)}`,
      withCheck: sql`${ownPartnerTransaction(t.organizationId)} AND ${isPayoutManager(t.organizationId)} AND ${t.status} IN ('deferred', 'in_review')`,
    }),
    pgPolicy("payout_staff_all", { for: "all", to: melpApp, using: melpStaff, withCheck: melpStaff }),
  ],
).enableRLS();
