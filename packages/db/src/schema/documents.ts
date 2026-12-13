/** Minimal access truth for a document; file storage arrives with its owning workflow. */
import { sql } from "drizzle-orm";
import { check, integer, pgPolicy, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authUser } from "./identity.js";
import { melpApp } from "./roles.js";
import { organization } from "./tenancy.js";
import { currentOrg, currentUser } from "./types.js";

export const documentAccessMetadata = pgTable(
  "document_access_metadata",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    ownerUserId: uuid("owner_user_id")
      .notNull()
      .references(() => authUser.id),
    visibility: text("visibility").notNull().default("private"),
    version: integer("version").notNull().default(1),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("document_visibility_check", sql`${t.visibility} IN ('private', 'organization')`),
    check("document_version_positive", sql`${t.version} > 0`),
    pgPolicy("document_app_reads_permitted", {
      for: "select",
      to: melpApp,
      using: sql`${t.organizationId} = ${currentOrg} AND ${t.deletedAt} IS NULL
        AND (${t.ownerUserId} = ${currentUser} OR ${t.visibility} = 'organization')`,
    }),
    pgPolicy("document_app_inserts_owned", {
      for: "insert",
      to: melpApp,
      withCheck: sql`${t.organizationId} = ${currentOrg} AND ${t.ownerUserId} = ${currentUser}
        AND ${t.deletedAt} IS NULL AND ${t.version} = 1`,
    }),
  ],
).enableRLS();
