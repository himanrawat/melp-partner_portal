import type { TeamResponse } from "@melp/contracts";
import type { Me } from "../team-model";

/*
 * DEVELOPMENT FIXTURES — never imported by production code. Only the Team dev
 * preview (loaded when NODE_ENV is not "production") uses them; it marks its
 * markup with DEV_FIXTURE_MARKER for the CI build check. People and
 * addresses are fictional (PRODUCT.md §Evidence on Hand).
 */

const DAY = 86_400_000;

export type SampleId = "team" | "alone" | "closed";

/** A populated team around the signed-in person, dated relative to `now`. */
export function sampleTeam(id: SampleId, me: Me, now: Date): TeamResponse {
  const at = (days: number) => new Date(now.getTime() + days * DAY).toISOString();
  const you = {
    id: "9a1b2c3d-4e5f-4a6b-8c7d-000000000001",
    userId: me.userId,
    name: me.name,
    email: me.email,
    role: me.role,
    joinedAt: at(-40),
  };
  if (id === "alone") return { members: [you], joinRequests: [], allowMembers: true, refreshedAt: at(0) };
  return {
    members: [
      you,
      {
        id: "9a1b2c3d-4e5f-4a6b-8c7d-000000000002",
        userId: "5b2c3d4e-5f6a-4b7c-8d9e-000000000002",
        name: "Priya Raman",
        email: "priya@quayside.example",
        role: "partner_admin",
        joinedAt: at(-38),
      },
      {
        id: "9a1b2c3d-4e5f-4a6b-8c7d-000000000003",
        userId: "5b2c3d4e-5f6a-4b7c-8d9e-000000000003",
        name: "Tomás Ortega",
        email: "tomas@quayside.example",
        role: "partner_sales",
        joinedAt: at(-21),
      },
      {
        id: "9a1b2c3d-4e5f-4a6b-8c7d-000000000004",
        userId: "5b2c3d4e-5f6a-4b7c-8d9e-000000000004",
        name: "Lena Fischer",
        email: "lena@quayside.example",
        role: "partner_finance",
        joinedAt: at(-12),
      },
    ],
    joinRequests: [
      {
        id: "7c3d4e5f-6a7b-4c8d-9e0f-000000000001",
        userId: "5b2c3d4e-5f6a-4b7c-8d9e-000000000005",
        name: "Sam Okoye",
        email: "sam@quayside.example",
        requestedAt: at(-1),
      },
    ],
    // "closed": Melp has not allowed this organization more members.
    allowMembers: id !== "closed",
    refreshedAt: new Date(now.getTime() - 60_000).toISOString(),
  };
}
