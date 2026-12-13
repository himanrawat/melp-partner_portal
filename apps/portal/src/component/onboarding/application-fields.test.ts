import { describe, expect, it } from "vitest";
import {
  fieldsFor,
  initialValues,
  sectionOf,
  sizeBounds,
  splitName,
  toAnswers,
  validateScreen,
  validateSection,
  type Values,
} from "./application-fields";

const complete: Values = {
  contact: {
    firstName: "Ana",
    lastName: "Silva",
    workEmail: "ana@example.com",
    phone: "+351 21 000 0000",
    jobTitle: "Partnerships lead",
  },
  company: {
    companyName: "Example Ltd",
    companyWebsite: "https://example.com",
    countryRegion: "europe",
    companyVertical: "it-services",
    companySize: "11-50",
  },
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
    expect(validateSection("partnership", affiliate)).toEqual({
      audienceType: "required",
      promotionChannels: "required",
    });
    expect(fieldsFor("partnership", "referral").map((f) => f.key)).toEqual(["track", "goals"]);
  });

  it("allows partnership goals to be empty", () => {
    const values: Values = { ...complete, partnership: { track: "referral", goals: "" } };
    expect(validateSection("partnership", values)).toEqual({});
    expect(toAnswers(values)?.partnership.goals).toBeNull();
  });
});

describe("toAnswers", () => {
  it("builds the contract's answers and drops affiliate-only fields for other tracks", () => {
    const values: Values = { ...complete, partnership: { ...complete.partnership, audienceType: "smb" } };
    expect(toAnswers(values)?.partnership).toEqual({
      track: "referral",
      goals: "Refer our customers.",
      audienceType: null,
      promotionChannels: null,
    });
  });

  it("returns null while a step is incomplete", () => {
    expect(toAnswers({ ...complete, company: {} })).toBeNull();
  });
});

describe("initialValues", () => {
  const person = { name: "Ana Maria Silva", email: "ana@example.com" };

  it("keeps saved progress and fills its gaps from sign-up", () => {
    const values = initialValues({ contact: { firstName: "Ana", lastName: "" } }, person, ["referral"]);
    expect(values.contact).toEqual({ firstName: "Ana", lastName: "Silva", workEmail: "ana@example.com" });
  });

  it("splits the sign-up name and offers the only open track to a new application", () => {
    const values = initialValues(null, person, ["referral"]);
    expect(values.contact).toMatchObject({ firstName: "Ana Maria", lastName: "Silva", workEmail: "ana@example.com" });
    expect(values.partnership.track).toBe("referral");
    expect(initialValues(null, person, ["referral", "affiliate"]).partnership.track).toBeUndefined();
  });

  it("always shows the account's email, whatever was saved", () => {
    expect(initialValues({ contact: { workEmail: "old@example.com" } }, person, ["referral"]).contact.workEmail).toBe(
      "ana@example.com",
    );
  });
});

describe("splitName", () => {
  it("takes the last word as the last name", () => {
    expect(splitName("  Mira   Okafor ")).toEqual({ firstName: "Mira", lastName: "Okafor" });
    expect(splitName("Cher")).toEqual({ firstName: "Cher", lastName: "" });
  });
});

describe("validateScreen", () => {
  it("checks you and your company together on the first screen", () => {
    expect(validateScreen("about", complete)).toEqual({});
    expect(
      validateScreen("about", {
        ...complete,
        contact: { ...complete.contact, phone: "" },
        company: { ...complete.company, companySize: "" },
      }),
    ).toEqual({ phone: "required", companySize: "required" });
  });

  it("finds the section a field of a screen belongs to", () => {
    expect(sectionOf("about", "companySize")).toBe("company");
    expect(sectionOf("about", "phone")).toBe("contact");
  });
});

describe("sizeBounds", () => {
  it("reads ranges and open-ended sizes", () => {
    expect(sizeBounds("11-50")).toEqual({ min: 11, max: 50 });
    expect(sizeBounds("5001+")).toEqual({ min: 5001, max: null });
    expect(sizeBounds("lots")).toBeNull();
  });
});
