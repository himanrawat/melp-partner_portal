import { describe, expect, it } from "vitest";
import { PartnerTrackSchema } from "@melp/contracts";
import { ConfigError, loadConfig } from "./config.js";

const DATABASE_URL = "postgresql://melp_app:secret@localhost:5432/melp_partner_portal";
const AUTH_DATABASE_URL = "postgresql://melp_auth:secret@localhost:5432/melp_partner_portal";
const BETTER_AUTH_SECRET = "a-local-development-secret-of-32+chars";
const REQUIRED = { DATABASE_URL, AUTH_DATABASE_URL, BETTER_AUTH_SECRET };

describe("loadConfig", () => {
  it("applies defaults for local development", () => {
    expect(loadConfig(REQUIRED)).toEqual({
      env: "development",
      port: 3002,
      logFormat: "pretty",
      shutdownDrainMs: 0,
      database: { url: DATABASE_URL, poolMax: 10, statementTimeoutMs: 15_000, connectTimeoutMs: 5_000 },
      auth: {
        databaseUrl: AUTH_DATABASE_URL,
        secret: BETTER_AUTH_SECRET,
        portalOrigin: "http://localhost:3000",
        apiPublicUrl: "http://localhost:3002",
        portalBaseDomain: null,
        staffApiToken: null,
      },
      onboarding: {
        tracks: PartnerTrackSchema.options,
        agreementVersion: "1",
        agreementUrl: null,
        introVideoUrl: null,
      },
    });
  });

  it("requires DATABASE_URL, AUTH_DATABASE_URL and BETTER_AUTH_SECRET", () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ DATABASE_URL, BETTER_AUTH_SECRET })).toThrow(/AUTH_DATABASE_URL/);
    expect(() => loadConfig({ DATABASE_URL, AUTH_DATABASE_URL })).toThrow(/BETTER_AUTH_SECRET/);
  });

  it("refuses a short auth secret", () => {
    expect(() => loadConfig({ ...REQUIRED, BETTER_AUTH_SECRET: "short" })).toThrow(/BETTER_AUTH_SECRET/);
  });

  it("keeps only the origin of PORTAL_ORIGIN", () => {
    expect(loadConfig({ ...REQUIRED, PORTAL_ORIGIN: "https://partners.example/" }).auth.portalOrigin).toBe(
      "https://partners.example",
    );
  });

  it("requires PORTAL_ORIGIN and API_PUBLIC_URL in production", () => {
    expect(() => loadConfig({ ...REQUIRED, NODE_ENV: "production" })).toThrow(/PORTAL_ORIGIN[\s\S]*API_PUBLIC_URL/);
  });

  it("uses JSON logs in production unless told otherwise", () => {
    expect(
      loadConfig({
        ...REQUIRED,
        NODE_ENV: "production",
        PORTAL_ORIGIN: "https://partners.example",
        API_PUBLIC_URL: "https://api.partners.example",
      }).logFormat,
    ).toBe("json");
  });

  it("refuses a short staff API token", () => {
    expect(() => loadConfig({ ...REQUIRED, MELP_STAFF_API_TOKEN: "short" })).toThrow(/MELP_STAFF_API_TOKEN/);
  });

  it("reads the open partner tracks, refusing unknown ones", () => {
    expect(loadConfig({ ...REQUIRED, ONBOARDING_TRACKS: "referral, reseller,referral" }).onboarding.tracks).toEqual([
      "referral",
      "reseller",
    ]);
    expect(() => loadConfig({ ...REQUIRED, ONBOARDING_TRACKS: "referral,franchise" })).toThrow(/ONBOARDING_TRACKS/);
    expect(() => loadConfig({ ...REQUIRED, ONBOARDING_TRACKS: " , " })).toThrow(/ONBOARDING_TRACKS/);
  });

  it("fails fast with every problem listed", () => {
    expect(() => loadConfig({ PORT: "abc", NODE_ENV: "staging" })).toThrow(ConfigError);
    expect(() => loadConfig({ PORT: "abc" })).toThrow(/PORT/);
  });
});
