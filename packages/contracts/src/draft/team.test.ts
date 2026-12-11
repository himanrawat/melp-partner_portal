import { describe, expect, it } from "vitest";
import { InviteRequestSchema, RoleChangeRequestSchema, TeamResponseSchema } from "./team.js";

const AT = "2026-12-11T09:00:00Z";
const member = { id: "0b6f3c1e-2d4a-4e8b-9c1d-3e5f7a9b1c01", userId: "1c7a4d2f-3e5b-4f9c-8d2e-4f6a8b0c2d02", name: "Ana Silva", email: "ana@example.com", role: "partner_admin", joinedAt: AT };

describe("TeamResponseSchema", () => {
  it("accepts a team with its pending invitations", () => {
    const invitation = { id: "2d8b5e3a-4f6c-4a0d-9e3f-5a7b9c1d3e03", email: "new@example.com", role: "partner_sales", invitedAt: AT, invitedBy: "Ana Silva", expiresAt: AT };
    expect(TeamResponseSchema.safeParse({ members: [member], invitations: [invitation], refreshedAt: AT }).success).toBe(true);
  });

  it("never has an empty team: the reader is always a member", () => {
    expect(TeamResponseSchema.safeParse({ members: [], invitations: [], refreshedAt: AT }).success).toBe(false);
  });
});

describe("requests", () => {
  it("only grants partner roles", () => {
    expect(RoleChangeRequestSchema.safeParse({ role: "partner_finance" }).success).toBe(true);
    expect(RoleChangeRequestSchema.safeParse({ role: "melp_admin" }).success).toBe(false);
    expect(InviteRequestSchema.safeParse({ email: "new@example.com", role: "melp_finance" }).success).toBe(false);
  });

  it("needs a valid email to invite", () => {
    expect(InviteRequestSchema.safeParse({ email: "not-an-email", role: "partner_sales" }).success).toBe(false);
  });
});
