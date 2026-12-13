import "server-only";
import { ActionsResponseSchema } from "@melp/contracts";
import { apiGet } from "../../lib/api/server";
import type { ActionsState } from "../../components/home/action-center/action-center";

/** HTTP status for an endpoint the API does not serve (an API older than B-1). */
const NOT_FOUND = 404;

/**
 * Home's Action Center from GET /actions, read on the server.
 *  - The endpoint answers: its items (empty until later B-phases add sources).
 *  - Not served (404): no actions source, the explained "not connected" state.
 *  - An outage or other failure: the error state, never an empty list.
 * A session that ended or lost access is left to the shell, which already redirects or denies.
 */
export async function loadActions(): Promise<ActionsState> {
  const result = await apiGet("/actions", ActionsResponseSchema);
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
