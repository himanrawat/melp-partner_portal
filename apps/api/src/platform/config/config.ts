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
  });
}
