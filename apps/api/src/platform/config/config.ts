import { PartnerTrackSchema, type PartnerTrack } from "@melp/contracts";
import { z } from "zod";

/**
 * Every environment variable the API reads, validated once at startup.
 * Business code never reads process.env; it injects AppConfig instead.
 */
const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(0).max(65_535).default(3002),
  LOG_FORMAT: z.enum(["json", "pretty"]).optional(),
  /**
   * How long to keep serving after SIGTERM while readiness reports
   * "unavailable", so the load balancer stops sending traffic first.
   * Set it below the load balancer's deregistration delay.
   */
  SHUTDOWN_DRAIN_MS: z.coerce.number().int().min(0).max(120_000).default(0),
  /**
   * The API's database login: melp_app, which owns nothing and cannot bypass
   * row-level security. Never the schema owner, never melp_ledger (only the
   * worker posts money). The API checks this at startup.
   */
  DATABASE_URL: z.string().url(),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  /** Cancels any single statement running longer than this. */
  DATABASE_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(100).max(600_000).default(15_000),
  /** How long to wait for a free connection or a new one before failing. */
  DATABASE_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(100).max(60_000).default(5_000),
  /**
   * Better Auth's own login: melp_auth, which reaches only the four identity
   * tables (ADR 0008). Checked at startup like DATABASE_URL.
   */
  AUTH_DATABASE_URL: z.string().url(),
  /** Signs session cookies. At least 32 characters; Better Auth refuses its default in production. */
  BETTER_AUTH_SECRET: z.string().min(32),
  /** The portal's origin: allowed for CORS with credentials and trusted by Better Auth. */
  PORTAL_ORIGIN: z.string().url().default("http://localhost:3000"),
  /**
   * The domain organization subdomains live under (`melppartner.com` for
   * abc.melppartner.com, ADR 0012), set for UAT and staging. The session
   * cookie is then shared across its subdomains and each one is a trusted
   * portal origin. Unset (local development): the portal has one address.
   */
  PORTAL_BASE_DOMAIN: z
    .string()
    .regex(/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, "a lower-case domain such as melppartner.com")
    .optional(),
  /** This API's public base URL, used by Better Auth for its routes and cookies. */
  API_PUBLIC_URL: z.string().url().optional(),
  /**
   * Bearer token for the Melp staff API (/staff/*) until staff sign-in is
   * designed (ADR 0010). Unset: the staff API refuses every request.
   */
  MELP_STAFF_API_TOKEN: z.string().min(32).optional(),
  /**
   * Partner tracks the program accepts applications for (ADR 0011), comma
   * separated, e.g. "referral,reseller". Unset: all of Melp's public tracks
   * (docs/PRODUCT.md).
   */
  ONBOARDING_TRACKS: z
    .string()
    .transform((value) =>
      value
        .split(",")
        .map((track) => track.trim())
        .filter((track) => track !== ""),
    )
    .pipe(z.array(PartnerTrackSchema).min(1))
    .optional(),
  /** The partner agreement version partners accept (ADR 0013); change it when the agreement changes. */
  PARTNER_AGREEMENT_VERSION: z.string().trim().min(1).max(100).default("1"),
  /** Where partners read the agreement before accepting it. HTTPS. */
  PARTNER_AGREEMENT_URL: z.url({ protocol: /^https$/ }).optional(),
  /** A short introduction to Melp shown after onboarding. HTTPS; unset hides that screen. */
  ONBOARDING_INTRO_VIDEO_URL: z.url({ protocol: /^https$/ }).optional(),
});

export interface AppConfig {
  readonly env: "development" | "test" | "production";
  readonly port: number;
  readonly logFormat: "json" | "pretty";
  readonly shutdownDrainMs: number;
  readonly database: {
    readonly url: string;
    readonly poolMax: number;
    readonly statementTimeoutMs: number;
    readonly connectTimeoutMs: number;
  };
  readonly auth: {
    readonly databaseUrl: string;
    readonly secret: string;
    readonly portalOrigin: string;
    /** Null: no organization subdomains (one portal address). */
    readonly portalBaseDomain: string | null;
    readonly apiPublicUrl: string;
    /** Null: the staff API is switched off. */
    readonly staffApiToken: string | null;
  };
  readonly onboarding: {
    /** Tracks offered in the partner application, in the order given. */
    readonly tracks: readonly PartnerTrack[];
    readonly agreementVersion: string;
    readonly agreementUrl: string | null;
    readonly introVideoUrl: string | null;
  };
}

export const APP_CONFIG = Symbol("APP_CONFIG");

export class ConfigError extends Error {
  constructor(issues: string[]) {
    super(`Invalid environment configuration:\n- ${issues.join("\n- ")}`);
    this.name = "ConfigError";
  }
}

export function loadConfig(env: Record<string, string | undefined>): AppConfig {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`));
  }
  const e = parsed.data;
  // The localhost defaults are for development only.
  if (e.NODE_ENV === "production") {
    const missing = (["PORTAL_ORIGIN", "API_PUBLIC_URL"] as const)
      .filter((key) => !env[key])
      .map((key) => `${key}: required in production`);
    if (missing.length) throw new ConfigError(missing);
  }
  return Object.freeze({
    env: e.NODE_ENV,
    port: e.PORT,
    logFormat: e.LOG_FORMAT ?? (e.NODE_ENV === "production" ? "json" : "pretty"),
    shutdownDrainMs: e.SHUTDOWN_DRAIN_MS,
    database: Object.freeze({
      url: e.DATABASE_URL,
      poolMax: e.DATABASE_POOL_MAX,
      statementTimeoutMs: e.DATABASE_STATEMENT_TIMEOUT_MS,
      connectTimeoutMs: e.DATABASE_CONNECT_TIMEOUT_MS,
    }),
    auth: Object.freeze({
      databaseUrl: e.AUTH_DATABASE_URL,
      secret: e.BETTER_AUTH_SECRET,
      portalOrigin: new URL(e.PORTAL_ORIGIN).origin,
      portalBaseDomain: e.PORTAL_BASE_DOMAIN ?? null,
      apiPublicUrl: e.API_PUBLIC_URL ?? `http://localhost:${e.PORT}`,
      staffApiToken: e.MELP_STAFF_API_TOKEN ?? null,
    }),
    onboarding: Object.freeze({
      tracks: Object.freeze([...new Set(e.ONBOARDING_TRACKS ?? PartnerTrackSchema.options)]),
      agreementVersion: e.PARTNER_AGREEMENT_VERSION,
      agreementUrl: e.PARTNER_AGREEMENT_URL ?? null,
      introVideoUrl: e.ONBOARDING_INTRO_VIDEO_URL ?? null,
    }),
  });
}
