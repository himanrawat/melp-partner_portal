/** Application roles and named permissions, separate from PostgreSQL logins. */
import { sql } from "drizzle-orm";
import { check, primaryKey, pgTable, text } from "drizzle-orm/pg-core";

export const appRole = pgTable(
  "role",
  {
    name: text("name").primaryKey(),
    description: text("description").notNull(),
  },
  (t) => [check("app_role_name_format", sql`${t.name} ~ '^[a-z][a-z0-9_]*$'`)],
);

export const permissionGrant = pgTable(
  "permission_grant",
  {
    roleName: text("role_name")
      .notNull()
      .references(() => appRole.name),
    permission: text("permission").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.roleName, t.permission] }),
    check("permission_name_format", sql`${t.permission} ~ '^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$'`),
  ],
);
