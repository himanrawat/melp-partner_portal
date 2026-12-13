import "server-only";
import { TeamResponseSchema } from "@melp/contracts";
import { apiGet } from "../../lib/api/server";
import type { TeamState } from "./team-view";

/**
 * The active organization's team from GET /team (contract team.ts), read on
 * the server for every page that shows it (Team, Home), so both show the
 * same thing.
 *  - The endpoint answers: its team.
 *  - This role may not read it (403): no team source. The Team page shows its
 *    no-access state; Home shows the signed-in person from the account record
 *    (team-model.ts memberRows); never sample colleagues.
 *  - An outage or any other failure: the error state, so a page never
 *    presents a missing list as an empty team.
 * A session that ended is left to the shell, which already redirects.
 */
export async function loadTeam(): Promise<TeamState> {
  const result = await apiGet("/team", TeamResponseSchema);
  switch (result.kind) {
    case "ok":
      return { status: "ready", data: result.data };
    case "unavailable":
      return { status: "error", lastRefreshedAt: null };
    case "failed":
      if (result.code === "forbidden") return { status: "ready", data: null };
      return { status: "error", lastRefreshedAt: null };
    case "unauthenticated":
      return { status: "ready", data: null };
  }
}
