import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "./config.js";

describe("loadConfig", () => {
  it("applies defaults for local development", () => {
    expect(loadConfig({})).toEqual({
      env: "development",
      port: 3002,
      logFormat: "pretty",
      shutdownDrainMs: 0,
    });
  });

  it("uses JSON logs in production unless told otherwise", () => {
    expect(loadConfig({ NODE_ENV: "production" }).logFormat).toBe("json");
  });

  it("fails fast with every problem listed", () => {
    expect(() => loadConfig({ PORT: "abc", NODE_ENV: "staging" })).toThrow(ConfigError);
    expect(() => loadConfig({ PORT: "abc" })).toThrow(/PORT/);
  });
});
