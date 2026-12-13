/**
 * Tables owned by the deals module (docs/PHASES.md B-4): deal registrations
 * and referrals, their activity, Melp's decisions, deal protection and the
 * joint Melp workspace link. Every row carries its organization, state,
 * actor and timestamps. Partners read and write only their own
 * organization's rows; Melp staff act through the staff API.
 *
 * Hand-written SQL in the B-4 security migration adds what Drizzle cannot
 * declare: FORCE ROW LEVEL SECURITY, the grants and the exclusion constraint
 * that keeps one compensation owner per customer at any moment.
 */
import { sql, type SQL } from "drizzle-orm";
import { check, date, index, integer, pgPolicy, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { ruleVersion } from "./commercial-rules.js";
import { melpApp } from "./roles.js";
import { organization } from "./tenancy.js";
import { currentOrg, currentUser, melpStaff, partnerMember } from "./types.js";

/** The row belongs to the organization the active member acts for. */
const ownOrganization = (organizationId: SQL | unknown) => sql`${partnerMember} AND ${organizationId} = ${currentOrg}`;

/**
 * How two registrations are recognised as the same customer: the website's
 * host when given, otherwise the company name, with the country. Lower case,
 * without "www.". Which rule Melp uses is an open question (docs/PHASES.md).
 */
const customerKey = (website: unknown, company: unknown, country: unknown) =>
  sql`lower(coalesce(regexp_replace(substring(${website} from '^https://([^/:?#]+)'), '^www\\.', ''), btrim(${company}))) || '|' || ${country}`;

/** Statuses a deal registration moves through (contracts deals.ts DealStatus). */
const DEAL_STATUSES = sql`'submitted', 'info_requested', 'in_review', 'accepted', 'rejected', 'conflict', 'expired', 'won', 'lost'`;
/** A referral has no protection, so it never expires. */
const REFERRAL_STATUSES = sql`'submitted', 'info_requested', 'in_review', 'accepted', 'rejected', 'conflict', 'won', 'lost'`;
/** Why Melp did not accept (contracts deals.ts DealReason). */
const REASONS = sql`'duplicate_registration', 'existing_customer', 'other_partner_owns', 'outside_track', 'missing_information', 'not_permitted', 'other'`;

/**
 * A partner's pre-sale deal registration. The review target and the rule
 * versions it came from are set at submission from the approved deal policy
 * and business calendar, or left empty when none is approved.
 */
export const dealRegistration = pgTable(
  "deal_registration",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    status: text("status").notNull().default("submitted"),
    /** The customer's company name. */
    customerName: text("customer_name").notNull(),
    customerWebsite: text("customer_website"),
    customerCountry: text("customer_country").notNull(),
    customerKey: text("customer_key")
      .notNull()
      .generatedAlwaysAs((): SQL =>
        customerKey(dealRegistration.customerWebsite, dealRegistration.customerName, dealRegistration.customerCountry),
      ),
    contactName: text("contact_name").notNull(),
    contactEmail: text("contact_email").notNull(),
    contactTitle: text("contact_title"),
    title: text("title").notNull(),
    description: text("description").notNull(),
    /** The partner's own estimate; never a Melp figure. */
    seats: integer("seats"),
    expectedCloseOn: date("expected_close_on"),
    notes: text("notes"),
    /** When Melp aims to decide, from the deal policy and calendar in force at submission. */
    reviewDueAt: timestamp("review_due_at", { withTimezone: true }),
    reviewPolicyVersionId: uuid("review_policy_version_id").references(() => ruleVersion.id),
    reviewCalendarVersionId: uuid("review_calendar_version_id").references(() => ruleVersion.id),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("deal_registration_status_values", sql`${t.status} IN (${DEAL_STATUSES})`),
    check("deal_registration_seats_positive", sql`${t.seats} IS NULL OR ${t.seats} > 0`),
    check(
      "deal_registration_review_rules",
      sql`(${t.reviewDueAt} IS NULL) = (${t.reviewPolicyVersionId} IS NULL) AND (${t.reviewDueAt} IS NULL) = (${t.reviewCalendarVersionId} IS NULL)`,
    ),
    index("deal_registration_org_updated").on(t.organizationId, t.updatedAt),
    pgPolicy("deal_member_reads", { for: "select", to: melpApp, using: ownOrganization(t.organizationId) }),
    pgPolicy("deal_member_registers", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${ownOrganization(t.organizationId)} AND ${t.createdBy} = ${currentUser} AND ${t.status} = 'submitted'`,
    }),
    pgPolicy("deal_staff_all", { for: "all", to: melpApp, using: melpStaff, withCheck: melpStaff }),
  ],
).enableRLS();

/** A partner's referral: status only, no protection or workspace (docs/PRODUCT.md). */
export const referral = pgTable(
  "referral",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    status: text("status").notNull().default("submitted"),
    customerName: text("customer_name").notNull(),
    customerWebsite: text("customer_website"),
    customerCountry: text("customer_country").notNull(),
    /** Matched against deal registrations in Melp's conflict review. */
    customerKey: text("customer_key")
      .notNull()
      .generatedAlwaysAs((): SQL =>
        customerKey(referral.customerWebsite, referral.customerName, referral.customerCountry),
      ),
    contactName: text("contact_name").notNull(),
    contactEmail: text("contact_email").notNull(),
    contactTitle: text("contact_title"),
    notes: text("notes"),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("referral_status_values", sql`${t.status} IN (${REFERRAL_STATUSES})`),
    index("referral_org_updated").on(t.organizationId, t.updatedAt),
    pgPolicy("referral_member_reads", { for: "select", to: melpApp, using: ownOrganization(t.organizationId) }),
    pgPolicy("referral_member_registers", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${ownOrganization(t.organizationId)} AND ${t.createdBy} = ${currentUser} AND ${t.status} = 'submitted'`,
    }),
    pgPolicy("referral_staff_all", { for: "all", to: melpApp, using: melpStaff, withCheck: melpStaff }),
  ],
).enableRLS();

/** Exactly one of a deal registration or a referral. */
const oneRecord = (deal: unknown, ref: unknown) => sql`(${deal} IS NULL) <> (${ref} IS NULL)`;

/** What happened to a deal or referral, and who did it, in order. */
export const dealActivity = pgTable(
  "deal_activity",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    dealRegistrationId: uuid("deal_registration_id").references(() => dealRegistration.id),
    referralId: uuid("referral_id").references(() => referral.id),
    event: text("event").notNull(),
    /** partner: a member (actor_user_id); melp: a staff member (staff_actor_id); system: a job. */
    actorKind: text("actor_kind").notNull(),
    actorUserId: uuid("actor_user_id"),
    staffActorId: uuid("staff_actor_id"),
    note: text("note"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("deal_activity_one_record", oneRecord(t.dealRegistrationId, t.referralId)),
    check(
      "deal_activity_event_values",
      sql`${t.event} IN ('submitted', 'info_requested', 'info_added', 'review_started', 'accepted', 'rejected',
        'conflict_found', 'extension_requested', 'extension_granted', 'extension_denied', 'workspace_created',
        'protection_expired', 'note')`,
    ),
    check(
      "deal_activity_actor",
      sql`(${t.actorKind} = 'partner' AND ${t.actorUserId} IS NOT NULL AND ${t.staffActorId} IS NULL)
        OR (${t.actorKind} = 'melp' AND ${t.actorUserId} IS NULL AND ${t.staffActorId} IS NOT NULL)
        OR (${t.actorKind} = 'system' AND ${t.actorUserId} IS NULL AND ${t.staffActorId} IS NULL)`,
    ),
    index("deal_activity_deal").on(t.dealRegistrationId, t.occurredAt),
    index("deal_activity_referral").on(t.referralId, t.occurredAt),
    pgPolicy("deal_activity_member_reads", { for: "select", to: melpApp, using: ownOrganization(t.organizationId) }),
    pgPolicy("deal_activity_member_writes", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${ownOrganization(t.organizationId)} AND ${t.actorKind} = 'partner' AND ${t.actorUserId} = ${currentUser}`,
    }),
    pgPolicy("deal_activity_staff_all", { for: "all", to: melpApp, using: melpStaff, withCheck: melpStaff }),
  ],
).enableRLS();

/** Melp's decision on a deal or referral, with the reason for anything but an acceptance. */
export const dealDecision = pgTable(
  "deal_decision",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    dealRegistrationId: uuid("deal_registration_id").references(() => dealRegistration.id),
    referralId: uuid("referral_id").references(() => referral.id),
    decision: text("decision").notNull(),
    reason: text("reason"),
    note: text("note"),
    staffActorId: uuid("staff_actor_id").notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("deal_decision_one_record", oneRecord(t.dealRegistrationId, t.referralId)),
    check("deal_decision_values", sql`${t.decision} IN ('accepted', 'rejected', 'conflict')`),
    check("deal_decision_reason_values", sql`${t.reason} IS NULL OR ${t.reason} IN (${REASONS})`),
    check("deal_decision_reason_when_refused", sql`(${t.decision} = 'accepted') = (${t.reason} IS NULL)`),
    pgPolicy("deal_decision_member_reads", { for: "select", to: melpApp, using: ownOrganization(t.organizationId) }),
    pgPolicy("deal_decision_staff_all", { for: "all", to: melpApp, using: melpStaff, withCheck: melpStaff }),
  ],
).enableRLS();

/**
 * Protection of an accepted deal: its period and extension terms are locked
 * from the deal policy version in force at acceptance. The B-4 security
 * migration adds an exclusion constraint: two active protections of the same
 * customer never overlap, so each deal has one compensation owner.
 */
export const dealProtection = pgTable(
  "deal_protection",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    dealRegistrationId: uuid("deal_registration_id")
      .notNull()
      .references(() => dealRegistration.id),
    customerKey: text("customer_key").notNull(),
    /** active: protects the deal between starts_at and ends_at; released: ended early by Melp. */
    state: text("state").notNull().default("active"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    extensionDays: integer("extension_days").notNull(),
    extensionsAllowed: integer("extensions_allowed").notNull(),
    extensionsUsed: integer("extensions_used").notNull().default(0),
    policyVersionId: uuid("policy_version_id")
      .notNull()
      .references(() => ruleVersion.id),
    staffActorId: uuid("staff_actor_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("deal_protection_one_per_deal").on(t.dealRegistrationId),
    check("deal_protection_state_values", sql`${t.state} IN ('active', 'released')`),
    check("deal_protection_period", sql`${t.endsAt} > ${t.startsAt}`),
    check(
      "deal_protection_extensions",
      sql`${t.extensionDays} > 0 AND ${t.extensionsAllowed} >= 0 AND ${t.extensionsUsed} BETWEEN 0 AND ${t.extensionsAllowed}`,
    ),
    pgPolicy("deal_protection_member_reads", { for: "select", to: melpApp, using: ownOrganization(t.organizationId) }),
    pgPolicy("deal_protection_staff_all", { for: "all", to: melpApp, using: melpStaff, withCheck: melpStaff }),
  ],
).enableRLS();

/** The joint Melp shared workspace of an accepted deal. Creating it waits for the workspace integration. */
export const workspaceLink = pgTable(
  "workspace_link",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    dealRegistrationId: uuid("deal_registration_id")
      .notNull()
      .references(() => dealRegistration.id),
    state: text("state").notNull().default("creating"),
    url: text("url"),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("workspace_link_one_per_deal").on(t.dealRegistrationId),
    check("workspace_link_state_values", sql`${t.state} IN ('creating', 'ready', 'failed')`),
    check("workspace_link_ready_url", sql`${t.state} <> 'ready' OR ${t.url} ~ '^https://'`),
    pgPolicy("workspace_link_member_reads", { for: "select", to: melpApp, using: ownOrganization(t.organizationId) }),
    pgPolicy("workspace_link_staff_all", { for: "all", to: melpApp, using: melpStaff, withCheck: melpStaff }),
  ],
).enableRLS();

/** A member's own favorites among their organization's deals and referrals (the Favorites tab). */
export const dealFavorite = pgTable(
  "deal_favorite",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    userId: uuid("user_id").notNull(),
    dealRegistrationId: uuid("deal_registration_id").references(() => dealRegistration.id),
    referralId: uuid("referral_id").references(() => referral.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("deal_favorite_one_record", oneRecord(t.dealRegistrationId, t.referralId)),
    unique("deal_favorite_user_deal").on(t.userId, t.dealRegistrationId),
    unique("deal_favorite_user_referral").on(t.userId, t.referralId),
    pgPolicy("deal_favorite_own", {
      for: "all",
      to: melpApp,
      using: sql`${ownOrganization(t.organizationId)} AND ${t.userId} = ${currentUser}`,
      withCheck: sql`${ownOrganization(t.organizationId)} AND ${t.userId} = ${currentUser}`,
    }),
  ],
).enableRLS();
