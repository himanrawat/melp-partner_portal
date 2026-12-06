import { schema } from "@melp/db";
import { betterAuth } from "better-auth";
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
 * Email + password sign-in with Better Auth's defaults (ADR 0008: hardening,
 * OAuth/SSO and admin approval come later). Sessions live in PostgreSQL;
 * Better Auth reaches the database only through melp_auth's pool.
 */
export function createAuth(config: AppConfig, pool: pg.Pool) {
  return betterAuth({
    appName: "Melp App Partner Portal",
    baseURL: config.auth.apiPublicUrl,
    basePath: AUTH_BASE_PATH,
    secret: config.auth.secret,
    trustedOrigins: [config.auth.portalOrigin],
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
    advanced: { database: { generateId: "uuid" } },
    emailAndPassword: { enabled: true },
    user: {
      additionalFields: {
        // Set by a Melp admin later; never from sign-up input.
        approvalStatus: { type: "string", required: false, input: false, defaultValue: "pending" },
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
