import { describe, expect, it } from "vitest";
import {
  SupportCaseCreateSchema,
  SupportCaseSchema,
  SupportCasesResponseSchema,
  SupportContactSchema,
} from "./support.js";

const AT = "2026-12-12T09:00:00Z";
const LATER = "2026-12-12T11:30:00+01:00";
const ID = (n: number) => `5c4b3a29-1807-4f6e-9d5c-${String(n).padStart(12, "0")}`;
const partner = { id: "m1", from: "partner", authorName: "Sample partner", body: "Sample description", sentAt: AT };
const melp = { id: "m2", from: "melp", authorName: "Sample agent", body: "Sample answer", sentAt: LATER };
const supportCase = {
  id: ID(1),
  reference: "SC-1",
  subject: "Sample subject",
  topic: "earnings",
  status: "open",
  createdAt: AT,
  updatedAt: AT,
  messages: [partner],
};
const contact = {
  email: "support@example.test",
  hours: null,
  firstReplyHours: 8,
  helpUrl: "https://help.example.test",
};

describe("SupportCaseSchema", () => {
  it("accepts a case that starts with the partner's description", () => {
    expect(SupportCaseSchema.safeParse(supportCase).success).toBe(true);
    expect(SupportCaseSchema.safeParse({ ...supportCase, messages: [melp] }).success).toBe(false);
    expect(SupportCaseSchema.safeParse({ ...supportCase, messages: [] }).success).toBe(false);
  });

  it("waits on the partner only after Melp has answered", () => {
    expect(SupportCaseSchema.safeParse({ ...supportCase, status: "waiting_on_partner" }).success).toBe(false);
    expect(
      SupportCaseSchema.safeParse({
        ...supportCase,
        status: "waiting_on_partner",
        updatedAt: LATER,
        messages: [partner, melp],
      }).success,
    ).toBe(true);
  });

  it("compares times across offsets, not as text", () => {
    // 10:30Z written with +01:00 is later than 09:00Z
    expect(SupportCaseSchema.safeParse({ ...supportCase, updatedAt: LATER }).success).toBe(true);
    expect(SupportCaseSchema.safeParse({ ...supportCase, createdAt: LATER, updatedAt: AT }).success).toBe(false);
  });

  it("refuses the same message twice", () => {
    expect(SupportCaseSchema.safeParse({ ...supportCase, messages: [partner, partner] }).success).toBe(false);
  });
});

describe("SupportContactSchema", () => {
  it("accepts only an HTTPS help centre", () => {
    expect(SupportContactSchema.safeParse(contact).success).toBe(true);
    expect(SupportContactSchema.safeParse({ ...contact, helpUrl: null }).success).toBe(true);
    expect(SupportContactSchema.safeParse({ ...contact, helpUrl: "http://help.example.test" }).success).toBe(false);
    expect(SupportContactSchema.safeParse({ ...contact, email: "not an email" }).success).toBe(false);
  });
});

describe("latest activity", () => {
  it("waits on the partner only while Melp's answer is the latest message, and is updated no earlier than it", () => {
    const reply = { ...partner, id: "m3", sentAt: "2026-12-12T12:00:00Z" };
    expect(
      SupportCaseSchema.safeParse({
        ...supportCase,
        status: "waiting_on_partner",
        updatedAt: reply.sentAt,
        messages: [partner, melp, reply],
      }).success,
    ).toBe(false);
    expect(
      SupportCaseSchema.safeParse({ ...supportCase, status: "open", updatedAt: AT, messages: [partner, melp] }).success,
    ).toBe(false);
  });
});

describe("ordering", () => {
  it("keeps messages oldest first and cases newest activity first", () => {
    expect(
      SupportCaseSchema.safeParse({
        ...supportCase,
        updatedAt: LATER,
        messages: [
          { ...partner, sentAt: LATER },
          { ...melp, sentAt: AT },
        ],
      }).success,
    ).toBe(false);
    const older = { ...supportCase, id: ID(2), reference: "SC-2" };
    const newer = { ...supportCase, updatedAt: LATER };
    expect(
      SupportCasesResponseSchema.safeParse({ canCreate: true, contact, items: [newer, older], refreshedAt: AT })
        .success,
    ).toBe(true);
    expect(
      SupportCasesResponseSchema.safeParse({ canCreate: true, contact, items: [older, newer], refreshedAt: AT })
        .success,
    ).toBe(false);
  });
});

describe("SupportCasesResponseSchema", () => {
  it("always carries a contact path, with or without cases", () => {
    expect(SupportCasesResponseSchema.safeParse({ canCreate: true, contact, items: [], refreshedAt: AT }).success).toBe(
      true,
    );
    expect(SupportCasesResponseSchema.safeParse({ canCreate: true, items: [], refreshedAt: AT }).success).toBe(false);
  });

  it("refuses the same case twice", () => {
    expect(
      SupportCasesResponseSchema.safeParse({
        canCreate: true,
        contact,
        items: [supportCase, supportCase],
        refreshedAt: AT,
      }).success,
    ).toBe(false);
  });
});

describe("SupportCaseCreateSchema", () => {
  it("trims the fields and refuses blanks, unknown topics and extra fields", () => {
    expect(SupportCaseCreateSchema.parse({ subject: "  Sample  ", topic: "other", description: " Text " })).toEqual({
      subject: "Sample",
      topic: "other",
      description: "Text",
    });
    expect(SupportCaseCreateSchema.safeParse({ subject: " ", topic: "other", description: "Text" }).success).toBe(
      false,
    );
    expect(
      SupportCaseCreateSchema.safeParse({ subject: "Sample", topic: "billing", description: "Text" }).success,
    ).toBe(false);
    expect(
      SupportCaseCreateSchema.safeParse({ subject: "Sample", topic: "other", description: "Text", status: "closed" })
        .success,
    ).toBe(false);
  });
});

describe("support text limits", () => {
  it("count user-perceived characters, not UTF-16 units", () => {
    const emoji = "🇮🇳".repeat(120);
    expect(SupportCaseCreateSchema.safeParse({ subject: emoji, topic: "other", description: "Text" }).success).toBe(
      true,
    );
    expect(SupportCaseSchema.safeParse({ ...supportCase, subject: emoji }).success).toBe(true);
    expect(
      SupportCaseCreateSchema.safeParse({ subject: "a".repeat(121), topic: "other", description: "Text" }).success,
    ).toBe(false);
  });
});
