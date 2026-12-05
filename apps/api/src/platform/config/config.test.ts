import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "./config.js";

const DATABASE_URL = "postgresql://melp_app:secret@localhost:5432/melp_partner_portal";

describe("loadConfig", () => {
  it("applies defaults for local development", () => {
    expect(loadConfig({ DATABASE_URL })).toEqual({
      env: "development",
      port: 3002,
      logFormat: "pretty",
      shutdownDrainMs: 0,
      database: { url: DATABASE_URL, poolMax: 10, statementTimeoutMs: 15_000, connectTimeoutMs: 5_000 },
    });
  });

  it("requires DATABASE_URL", () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });

  it("uses JSON logs in production unless told otherwise", () => {
    expect(loadConfig({ NODE_ENV: "production", DATABASE_URL }).logFormat).toBe("json");
  });

  it("fails fast with every problem listed", () => {
    expect(() => loadConfig({ PORT: "abc", NODE_ENV: "staging" })).toThrow(ConfigError);
    expect(() => loadConfig({ PORT: "abc" })).toThrow(/PORT/);
  });
});
