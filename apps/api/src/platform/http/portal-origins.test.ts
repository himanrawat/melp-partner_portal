import { describe, expect, it } from "vitest";
import { isPortalOrigin, workspaceLabel, workspaceOfOrigin } from "./portal-origins.js";

const local = { portalOrigin: "http://localhost:3000", portalBaseDomain: null };
const uat = { portalOrigin: "https://melppartner.com", portalBaseDomain: "melppartner.com" };

describe("isPortalOrigin", () => {
  it("accepts only the portal's own origin when no base domain is set", () => {
    expect(isPortalOrigin("http://localhost:3000", local)).toBe(true);
    expect(isPortalOrigin("http://abc.localhost:3000", local)).toBe(false);
  });

  it("accepts organization subdomains of the base domain on the portal's scheme", () => {
    expect(isPortalOrigin("https://abc.melppartner.com", uat)).toBe(true);
    expect(isPortalOrigin("https://abc-2.melppartner.com", uat)).toBe(true);
    expect(isPortalOrigin("http://abc.melppartner.com", uat)).toBe(false);
    expect(isPortalOrigin("https://a.b.melppartner.com", uat)).toBe(false);
    expect(isPortalOrigin("https://abc.melppartner.com.evil.example", uat)).toBe(false);
    expect(isPortalOrigin("https://evilmelppartner.com", uat)).toBe(false);
    expect(isPortalOrigin("https://abc.melppartner.com:8443", uat)).toBe(false);
    expect(isPortalOrigin("not a url", uat)).toBe(false);
  });
});

describe("workspaceOfOrigin", () => {
  it("reads the organization's label from a subdomain origin only", () => {
    expect(workspaceOfOrigin("https://abc.melppartner.com", uat)).toBe("abc");
    expect(workspaceOfOrigin("https://melppartner.com", uat)).toBeNull();
    expect(workspaceOfOrigin("https://abc.melppartner.com", local)).toBeNull();
  });

  it("accepts a forwarded label only when it is one", () => {
    expect(workspaceLabel("abc-2")).toBe("abc-2");
    expect(workspaceLabel("Abc")).toBeNull();
    expect(workspaceLabel(undefined)).toBeNull();
  });
});
