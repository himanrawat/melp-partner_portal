import type { TeamResponse } from "@melp/contracts";
import { describe, expect, it } from "vitest";
import {
  adminNames,
  alreadyInvolved,
  canManage,
  failureKey,
  isBasicRole,
  memberRows,
  savingMembers,
  withPending,
  withProblem,
  withRole,
  withoutRequest,
  type Me,
  type PendingChange,
} from "./team-model";

const AT = "2026-12-11T09:00:00Z";
const me: Me = { userId: "u-me", name: "Ana Silva", email: "ana@example.com", role: "partner_admin" };
const team: TeamResponse = {
  members: [
    {
      id: "00000000-0000-4000-8000-000000000002",
      userId: "u-2",
      name: "Zoë Brandt",
      email: "zoe@example.com",
      role: "partner_sales",
      joinedAt: AT,
    },
    {
      id: "00000000-0000-4000-8000-000000000003",
      userId: "u-3",
      name: "Émile Durand",
      email: "emile@example.com",
      role: "partner_admin",
      joinedAt: AT,
    },
    {
      id: "00000000-0000-4000-8000-000000000001",
      userId: "u-me",
      name: "Ana Silva",
      email: "ana@example.com",
      role: "partner_admin",
      joinedAt: AT,
    },
  ],
  joinRequests: [
    {
      id: "00000000-0000-4000-8000-000000000009",
      userId: "u-9",
      name: "Nia New",
      email: "New@Example.com",
      requestedAt: AT,
    },
  ],
  allowMembers: true,
  refreshedAt: AT,
};

describe("memberRows", () => {
  it("shows only the signed-in person when there is no team source, never sample colleagues", () => {
    const rows = memberRows(null, me, "en");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Ana Silva", isYou: true, memberId: null, joinedAt: null });
  });

  it("puts you first, then sorts names for the reader's locale", () => {
    expect(memberRows(team, me, "en").map((r) => r.name)).toEqual(["Ana Silva", "Émile Durand", "Zoë Brandt"]);
  });
});

describe("changes", () => {
  it("changes one member's role without touching the original", () => {
    const changed = withRole(team, "00000000-0000-4000-8000-000000000002", "partner_finance");
    expect(changed.members.find((m) => m.userId === "u-2")?.role).toBe("partner_finance");
    expect(team.members.find((m) => m.userId === "u-2")?.role).toBe("partner_sales");
  });

  it("removes a decided join request", () => {
    expect(withoutRequest(team, "00000000-0000-4000-8000-000000000009").joinRequests).toEqual([]);
  });

  it("catches an address already in the team or asking to join, ignoring case", () => {
    expect(alreadyInvolved(team, me, "new@example.com")).toBe(true);
    expect(alreadyInvolved(team, me, " ZOE@example.com ")).toBe(true);
    expect(alreadyInvolved(null, me, "ana@example.com")).toBe(true);
    expect(alreadyInvolved(team, me, "someone@example.com")).toBe(false);
  });
});

describe("roles", () => {
  it("lets only partner admins manage the team and names them on denial", () => {
    expect(canManage("partner_admin")).toBe(true);
    expect(canManage("partner_sales")).toBe(false);
    expect(adminNames(memberRows(team, me, "en"))).toEqual(["Ana Silva", "Émile Durand"]);
  });

  it("leaves an admin's role to Melp", () => {
    expect(isBasicRole("partner_finance")).toBe(true);
    expect(isBasicRole("partner_admin")).toBe(false);
  });
});

describe("failureKey", () => {
  it("explains denials and conflicts separately from outages", () => {
    expect(failureKey({ kind: "failed", status: 403, code: "forbidden" })).toBe("failDenied");
    expect(failureKey({ kind: "failed", status: 409, code: "conflict" })).toBe("failConflict");
    expect(failureKey({ kind: "failed", status: 404, code: "not_found" })).toBe("failUnavailable");
    expect(failureKey({ kind: "unauthenticated" })).toBe("failSession");
  });
});

describe("pending changes", () => {
  const zoe = "00000000-0000-4000-8000-000000000002";
  const emile = "00000000-0000-4000-8000-000000000003";
  const requestId = "00000000-0000-4000-8000-000000000009";
  const pending: readonly PendingChange[] = [
    { kind: "role", id: "c1", memberId: zoe, role: "partner_finance" },
    { kind: "decide", id: "c2", requestId },
  ];

  it("lays every pending change over the confirmed team", () => {
    const shown = withPending(team, pending);
    expect(shown?.members.find((m) => m.id === zoe)?.role).toBe("partner_finance");
    expect(shown?.joinRequests).toHaveLength(0);
    expect(savingMembers(pending)).toEqual(new Set([zoe]));
  });

  it("drops only the failed change, keeping another one still in flight", () => {
    const afterFailure = pending.filter((c) => c.id !== "c2");
    const confirmed = withRole(team, emile, "partner_sales");
    const shown = withPending(confirmed, afterFailure);
    expect(shown?.joinRequests.map((r) => r.id)).toEqual([requestId]);
    expect(shown?.members.find((m) => m.id === zoe)?.role).toBe("partner_finance");
    expect(shown?.members.find((m) => m.id === emile)?.role).toBe("partner_sales");
  });

  it("has nothing to lay over when there is no team source", () => {
    expect(withPending(null, pending)).toBeNull();
  });
});

describe("problems", () => {
  it("keeps each failed change with its own item and clears only the one changed again", () => {
    const both = withProblem(withProblem(new Map(), "a", "failDenied"), "b", "failConflict");
    expect([...both]).toEqual([
      ["a", "failDenied"],
      ["b", "failConflict"],
    ]);
    expect([...withProblem(both, "a", null)]).toEqual([["b", "failConflict"]]);
  });
});
