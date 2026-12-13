import { describe, expect, it } from "vitest";
import { baseDomainOf, readWorkspaceHost, workspaceUrl } from "./workspace-host";

const BASE = "melp.test";

describe("baseDomainOf", () => {
  it("accepts a lower-case domain and normalizes case and spaces", () => {
    expect(baseDomainOf(" Melp.Test ")).toBe(BASE);
  });

  it("turns subdomains off when unset or invalid", () => {
    expect(baseDomainOf(undefined)).toBeNull();
    expect(baseDomainOf("")).toBeNull();
    expect(baseDomainOf("localhost")).toBeNull();
    expect(baseDomainOf("https://melp.test")).toBeNull();
  });
});

describe("readWorkspaceHost", () => {
  it("reads an organization subdomain and keeps the port", () => {
    expect(readWorkspaceHost({ host: "abc-partners.melp.test:3000", protocol: "http:", base: BASE })).toEqual({
      protocol: "http:",
      port: ":3000",
      base: BASE,
      slug: "abc-partners",
    });
  });

  it("reads the base domain as no organization", () => {
    expect(readWorkspaceHost({ host: "melp.test", protocol: "https:", base: BASE })).toEqual({
      protocol: "https:",
      port: "",
      base: BASE,
      slug: null,
    });
  });

  it("drops the scheme's default port", () => {
    expect(readWorkspaceHost({ host: "abc.melp.test:443", protocol: "https:", base: BASE })?.port).toBe("");
  });

  it("ignores hosts outside the base domain, deeper subdomains and bad labels", () => {
    expect(readWorkspaceHost({ host: "localhost:3000", protocol: "http:", base: BASE })).toBeNull();
    expect(readWorkspaceHost({ host: "evilmelp.test", protocol: "http:", base: BASE })).toBeNull();
    expect(readWorkspaceHost({ host: "a.b.melp.test", protocol: "http:", base: BASE })).toBeNull();
    expect(readWorkspaceHost({ host: "-abc.melp.test", protocol: "http:", base: BASE })).toBeNull();
  });

  it("does nothing when subdomains are off or the host is missing", () => {
    expect(readWorkspaceHost({ host: "abc.melp.test", protocol: "http:", base: null })).toBeNull();
    expect(readWorkspaceHost({ host: null, protocol: "http:", base: BASE })).toBeNull();
  });
});

describe("workspaceUrl", () => {
  it("builds the organization's URL on the same scheme and port", () => {
    const at = { protocol: "http:", port: ":3000", base: BASE, slug: null };
    expect(workspaceUrl(at, "abc", "/en/home")).toBe("http://abc.melp.test:3000/en/home");
  });
});
