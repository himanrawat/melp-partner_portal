import { ACCOUNT_CLOSED } from "@melp/contracts";
import { schema } from "@melp/db";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/node-postgres";
import type pg from "pg";
import type { AppConfig } from "../config/config.js";

/** Injection tokens: Better Auth's instance and its own pool (melp_auth). */
export const AUTH = Symbol("AUTH");
export const AUTH_POOL = Symbol("AUTH_POOL");

/** Where Better Auth's routes are mounted (configure-app.ts). */
export const AUTH_BASE_PATH = "/api/auth";

/**
 * Email + password sign-in with Better Auth's defaults (ADR 0008). Sessions
 * live in PostgreSQL; Better Auth reaches the database only through
 * melp_auth's pool. Sign-up goes through POST /sign-up, which checks the
 * company domain first, so Better Auth's own sign-up route is off; a declined
 * account cannot start a session (ADR 0010).
 */
export function createAuth(config: AppConfig, pool: pg.Pool) {
  return betterAuth({
    appName: "Melp App Partner Portal",
    baseURL: config.auth.apiPublicUrl,
    basePath: AUTH_BASE_PATH,
    secret: config.auth.secret,
    trustedOrigins: trustedOrigins(config),
    telemetry: { enabled: false },
    database: drizzleAdapter(drizzle(pool), {
      provider: "pg",
      schema: {
        user: schema.authUser,
        session: schema.authSession,
        account: schema.identityLink,
        verification: schema.authVerification,
      },
    }),
    advanced: {
      database: { generateId: "uuid" },
      // One sign-in for every organization subdomain (ADR 0012).
      ...(config.auth.portalBaseDomain === null
        ? {}
        : { crossSubDomainCookies: { enabled: true, domain: config.auth.portalBaseDomain } }),
    },
    emailAndPassword: { enabled: true, disableSignUp: true },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const row = await pool.query<{ approval_status: string }>(
              "SELECT approval_status FROM auth_user WHERE id = $1",
              [session.userId],
            );
            if (row.rows[0]?.approval_status === "rejected") {
              throw new APIError("FORBIDDEN", { code: ACCOUNT_CLOSED, message: "This account was closed." });
            }
            return { data: session };
          },
        },
      },
    },
    user: {
      additionalFields: {
        // Set by Melp staff (ADR 0010); never from sign-up input.
        approvalStatus: { type: "string", required: false, input: false, defaultValue: "pending" },
        // A temporary password Melp or an admin issued; cleared by POST /me/password.
        mustChangePassword: { type: "boolean", required: false, input: false, defaultValue: false },
      },
    },
    session: {
      additionalFields: {
        // Changed only through PUT /me/active-organization.
        activeOrganizationId: { type: "string", required: false, input: false },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** The portal, plus each organization subdomain of the base domain when one is set (ADR 0012). */
function trustedOrigins(config: AppConfig): string[] {
  const { portalOrigin, portalBaseDomain } = config.auth;
  if (portalBaseDomain === null) return [portalOrigin];
  const portal = new URL(portalOrigin);
  return [portalOrigin, `${portal.protocol}//*.${portalBaseDomain}${portal.port ? `:${portal.port}` : ""}`];
}
