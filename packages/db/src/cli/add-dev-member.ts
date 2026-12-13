/**
 * `pnpm --filter @melp/db add-dev-member <email> "<organization name>" [role]`
 *
 * Local development only, until the external admin app approves users and
 * assigns them to partner organizations (ADR 0008). Adds an already signed-up
 * user to an organization (created if missing) with a partner role.
 * Runs as the schema owner (DATABASE_MIGRATION_URL); refuses in production.
 */
import pg from "pg";

const ROLES = ["partner_admin", "partner_sales", "partner_finance", "partner_marketing"];
const [email, organizationName, role = "partner_admin"] = process.argv.slice(2);

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

if (process.env.NODE_ENV === "production") fail("add-dev-member is for local development only.");
if (!email || !organizationName) fail('Usage: add-dev-member <email> "<organization name>" [role]');
if (!ROLES.includes(role)) fail(`Role must be one of: ${ROLES.join(", ")}`);
const url = process.env.DATABASE_MIGRATION_URL;
if (!url) fail("DATABASE_MIGRATION_URL is not set.");

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("BEGIN");
  const user = await client.query<{ id: string }>("SELECT id FROM auth_user WHERE lower(email) = lower($1)", [email]);
  const userId = user.rows[0]?.id;
  if (!userId) fail(`No user with email ${email}. Sign up first (POST /api/auth/sign-up/email).`);
  const existing = await client.query<{ id: string }>(
    "SELECT id FROM organization WHERE name = $1 ORDER BY id LIMIT 1",
    [organizationName],
  );
  const organizationId =
    existing.rows[0]?.id ??
    (await client.query<{ id: string }>("INSERT INTO organization (name) VALUES ($1) RETURNING id", [organizationName]))
      .rows[0]!.id;
  await client.query(
    `INSERT INTO organization_membership (organization_id, user_id, role) VALUES ($1, $2, $3)
     ON CONFLICT (organization_id, user_id) DO UPDATE SET role = EXCLUDED.role, status = 'active'`,
    [organizationId, userId, role],
  );
  await client.query("COMMIT");
  console.log(`${email} is now ${role} of ${organizationName} (${organizationId}).`);
} catch (error) {
  await client.query("ROLLBACK").catch(() => undefined);
  fail(`add-dev-member failed: ${error instanceof Error ? error.message : String(error)}`);
} finally {
  await client.end();
}
