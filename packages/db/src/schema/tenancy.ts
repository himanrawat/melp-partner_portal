/** Tables owned by the organizations module (and its sample tenant table). */
import { sql } from "drizzle-orm";
import { pgPolicy, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { currentOrg } from "./types.js";

export const organization = pgTable(
  "organization",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
  },
  (t) => [pgPolicy("organization_reads_self", { for: "select", using: sql`${t.id} = ${currentOrg}` })],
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
