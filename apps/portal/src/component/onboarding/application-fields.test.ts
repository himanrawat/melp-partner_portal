import { describe, expect, it } from "vitest";
import { fieldsFor, initialValues, sizeBounds, toAnswers, validateSection, type Values } from "./application-fields";

const complete: Values = {
  contact: { firstName: "Ana", lastName: "Silva", workEmail: "ana@example.com", phone: "+351 21 000 0000", jobTitle: "Partnerships lead", department: "partnerships" },
  company: { companyName: "Example Ltd", companyWebsite: "https://example.com", address: "1 Example Street", city: "Lisbon", postalCode: "1000-001", countryRegion: "europe", companyVertical: "it-services", companySize: "11-50" },
  partnership: { track: "referral", goals: "Refer our customers." },
};

describe("validateSection", () => {
  it("marks missing and malformed answers separately", () => {
    const values: Values = { ...complete, contact: { ...complete.contact, firstName: " ", workEmail: "not-an-email" } };
    expect(validateSection("contact", values)).toEqual({ firstName: "required", workEmail: "invalid" });
  });

  it("asks affiliates for audience and channels, and no one else", () => {
    expect(validateSection("partnership", complete)).toEqual({});
    const affiliate: Values = { ...complete, partnership: { track: "affiliate", goals: "Write about Melp." } };
    expect(validateSection("partnership", affiliate)).toEqual({ audienceType: "required", promotionChannels: "required" });
    expect(fieldsFor("partnership", "referral").map((f) => f.key)).toEqual(["track", "goals"]);
  });
});

describe("toAnswers", () => {
  it("builds the contract's answers and drops affiliate-only fields for other tracks", () => {
    const values: Values = { ...complete, partnership: { ...complete.partnership, audienceType: "smb" } };
    expect(toAnswers(values)?.partnership).toEqual({ track: "referral", goals: "Refer our customers.", audienceType: null, promotionChannels: null });
  });

  it("returns null while a step is incomplete", () => {
    expect(toAnswers({ ...complete, company: {} })).toBeNull();
  });
});

describe("initialValues", () => {
  it("keeps saved progress", () => {
    expect(initialValues({ contact: { firstName: "Ana" } }, "x@example.com", ["referral"]).contact).toEqual({ firstName: "Ana" });
  });

  it("offers the signed-in email and the only open track to a new application", () => {
    const values = initialValues(null, "ana@example.com", ["referral"]);
    expect(values.contact.workEmail).toBe("ana@example.com");
    expect(values.partnership.track).toBe("referral");
    expect(initialValues(null, "ana@example.com", ["referral", "affiliate"]).partnership.track).toBeUndefined();
  });
});

describe("sizeBounds", () => {
  it("reads ranges and open-ended sizes", () => {
    expect(sizeBounds("11-50")).toEqual({ min: 11, max: 50 });
    expect(sizeBounds("5001+")).toEqual({ min: 5001, max: null });
    expect(sizeBounds("lots")).toBeNull();
  });
});
