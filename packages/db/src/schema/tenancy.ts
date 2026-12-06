/** Tables owned by the organizations module (and its sample tenant table). */
import { sql } from "drizzle-orm";
import { pgPolicy, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { melpApp } from "./roles.js";
import { currentOrg, currentUser } from "./types.js";

export const organization = pgTable(
  "organization",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
  },
  (t) => [
    pgPolicy("organization_reads_self", { for: "select", using: sql`${t.id} = ${currentOrg}` }),
    // Lets a signed-in user list the partner accounts they belong to (GET /me/organizations).
    pgPolicy("organization_app_reads_member_orgs", {
      for: "select",
      to: melpApp,
      using: sql`${t.id} IN (SELECT m.organization_id FROM organization_membership m
        WHERE m.user_id = ${currentUser} AND m.status = 'active')`,
    }),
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
