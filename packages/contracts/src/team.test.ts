import { describe, expect, it } from "vitest";
import {
  AcceptJoinRequestSchema,
  AddMemberRequestSchema,
  RoleChangeRequestSchema,
  TeamResponseSchema,
} from "./team.js";

const AT = "2026-12-11T09:00:00Z";
const member = {
  id: "0b6f3c1e-2d4a-4e8b-9c1d-3e5f7a9b1c01",
  userId: "1c7a4d2f-3e5b-4f9c-8d2e-4f6a8b0c2d02",
  name: "Ana Silva",
  email: "ana@example.com",
  role: "partner_admin",
  joinedAt: AT,
};
const request = {
  id: "2d8b5e3a-4f6c-4a0d-9e3f-5a7b9c1d3e03",
  userId: "3e9c6f4b-5a7d-4b1e-8f4a-6b8c0d2e4f04",
  name: "Ben Ito",
  email: "ben@example.com",
  requestedAt: AT,
};

describe("TeamResponseSchema", () => {
  it("accepts a team with its join requests", () => {
    expect(
      TeamResponseSchema.safeParse({ members: [member], joinRequests: [request], allowMembers: true, refreshedAt: AT })
        .success,
    ).toBe(true);
  });

  it("never has an empty team: the reader is always a member", () => {
    expect(
      TeamResponseSchema.safeParse({ members: [], joinRequests: [], allowMembers: false, refreshedAt: AT }).success,
    ).toBe(false);
  });
});

describe("requests", () => {
  it("only gives basic partner roles: Melp alone makes an admin", () => {
    expect(RoleChangeRequestSchema.safeParse({ role: "partner_finance" }).success).toBe(true);
    expect(RoleChangeRequestSchema.safeParse({ role: "partner_admin" }).success).toBe(false);
    expect(AcceptJoinRequestSchema.safeParse({ role: "partner_admin" }).success).toBe(false);
    expect(
      AddMemberRequestSchema.safeParse({ name: "Ben", email: "ben@example.com", role: "melp_finance" }).success,
    ).toBe(false);
  });

  it("needs a name and a valid email to add a member, and lower-cases the email", () => {
    expect(
      AddMemberRequestSchema.safeParse({ name: " ", email: "ben@example.com", role: "partner_sales" }).success,
    ).toBe(false);
    expect(
      AddMemberRequestSchema.safeParse({ name: "Ben", email: "not-an-email", role: "partner_sales" }).success,
    ).toBe(false);
    expect(AddMemberRequestSchema.parse({ name: "Ben", email: " Ben@Example.com ", role: "partner_sales" }).email).toBe(
      "ben@example.com",
    );
  });
});
