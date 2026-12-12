import { describe, expect, it } from "vitest";
import { SupportCaseCreateSchema, SupportCaseSchema, SupportCasesResponseSchema, SupportContactSchema } from "./support.js";

const AT = "2026-12-12T09:00:00Z";
const LATER = "2026-12-12T11:30:00+01:00";
const ID = (n: number) => `5c4b3a29-1807-4f6e-9d5c-${String(n).padStart(12, "0")}`;
const partner = { id: "m1", from: "partner", authorName: "Sample partner", body: "Sample description", sentAt: AT };
const melp = { id: "m2", from: "melp", authorName: "Sample agent", body: "Sample answer", sentAt: LATER };
const supportCase = { id: ID(1), reference: "SC-1", subject: "Sample subject", topic: "earnings", status: "open", createdAt: AT, updatedAt: AT, messages: [partner] };
const contact = { email: "support@example.test", hours: null, firstReplyHours: 8, helpUrl: "https://help.example.test" };

describe("SupportCaseSchema", () => {
  it("accepts a case that starts with the partner's description", () => {
    expect(SupportCaseSchema.safeParse(supportCase).success).toBe(true);
    expect(SupportCaseSchema.safeParse({ ...supportCase, messages: [melp] }).success).toBe(false);
    expect(SupportCaseSchema.safeParse({ ...supportCase, messages: [] }).success).toBe(false);
  });

  it("waits on the partner only after Melp has answered", () => {
    expect(SupportCaseSchema.safeParse({ ...supportCase, status: "waiting_on_partner" }).success).toBe(false);
    expect(SupportCaseSchema.safeParse({ ...supportCase, status: "waiting_on_partner", updatedAt: LATER, messages: [partner, melp] }).success).toBe(true);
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

describe("SupportCasesResponseSchema", () => {
  it("always carries a contact path, with or without cases", () => {
    expect(SupportCasesResponseSchema.safeParse({ canCreate: true, contact, items: [], refreshedAt: AT }).success).toBe(true);
    expect(SupportCasesResponseSchema.safeParse({ canCreate: true, items: [], refreshedAt: AT }).success).toBe(false);
  });

  it("refuses the same case twice", () => {
    expect(SupportCasesResponseSchema.safeParse({ canCreate: true, contact, items: [supportCase, supportCase], refreshedAt: AT }).success).toBe(false);
  });
});

describe("SupportCaseCreateSchema", () => {
  it("trims the fields and refuses blanks, unknown topics and extra fields", () => {
    expect(SupportCaseCreateSchema.parse({ subject: "  Sample  ", topic: "other", description: " Text " })).toEqual({ subject: "Sample", topic: "other", description: "Text" });
    expect(SupportCaseCreateSchema.safeParse({ subject: " ", topic: "other", description: "Text" }).success).toBe(false);
    expect(SupportCaseCreateSchema.safeParse({ subject: "Sample", topic: "billing", description: "Text" }).success).toBe(false);
    expect(SupportCaseCreateSchema.safeParse({ subject: "Sample", topic: "other", description: "Text", status: "closed" }).success).toBe(false);
  });
});
