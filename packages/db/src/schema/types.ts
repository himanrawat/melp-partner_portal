import { sql } from "drizzle-orm";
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
