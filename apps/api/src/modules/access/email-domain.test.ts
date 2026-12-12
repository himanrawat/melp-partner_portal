import { describe, expect, it } from "vitest";
import { companyDomainOf, emailDomainOf } from "./email-domain.js";

describe("emailDomainOf", () => {
  it("returns the lower-case domain after the last @", () => {
    expect(emailDomainOf("Mira@Quayside.Example")).toBe("quayside.example");
    expect(emailDomainOf("odd@name@abc.com")).toBe("abc.com");
  });

  it("returns null without a usable domain", () => {
    expect(emailDomainOf("no-at-sign")).toBeNull();
    expect(emailDomainOf("@abc.com")).toBeNull();
    expect(emailDomainOf("mira@")).toBeNull();
  });
});

describe("companyDomainOf", () => {
  it("groups work domains", () => {
    expect(companyDomainOf("mira@abc.com")).toBe("abc.com");
  });

  it("never groups public email providers", () => {
    expect(companyDomainOf("mira@gmail.com")).toBeNull();
    expect(companyDomainOf("mira@Outlook.com")).toBeNull();
  });
});
