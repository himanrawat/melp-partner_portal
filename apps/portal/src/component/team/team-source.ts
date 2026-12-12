import "server-only";
import { TeamResponseSchema } from "@melp/contracts/draft";
import { apiGet } from "../../lib/api/server";
import type { TeamState } from "./team-view";

/** HTTP status for an endpoint the API does not serve (yet). */
const NOT_FOUND = 404;

/**
 * The active organization's team from GET /team (draft contract team.ts),
 * read on the server for every page that shows it (Team, Home), so both show
 * the same thing.
 *  - The endpoint answers: its team.
 *  - Not served yet (404; backend phase B-3 builds it) or not readable by this
 *    role: no team source, and pages show the signed-in person from the
 *    account record (team-model.ts memberRows); never sample colleagues.
 *  - An outage: the error state, so a page never presents a missing list as
 *    an empty team.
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
      if (result.status === NOT_FOUND || result.code === "forbidden") return { status: "ready", data: null };
      return { status: "error", lastRefreshedAt: null };
    case "unauthenticated":
      return { status: "ready", data: null };
  }
}
