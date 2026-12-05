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
});

export interface AppConfig {
  readonly env: "development" | "test" | "production";
  readonly port: number;
  readonly logFormat: "json" | "pretty";
  readonly shutdownDrainMs: number;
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
  });
}
