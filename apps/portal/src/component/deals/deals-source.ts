import "server-only";
import { DealListResponseSchema } from "@melp/contracts";
import { apiGet } from "../../lib/api/server";
import { listPath } from "./deals-api";
import type { DealsState } from "./deals-view";

/**
 * The first page of the Deals list from GET /deals (contract deals.ts), read
 * on the server.
 *  - The endpoint answers: the list (empty when nothing is registered yet).
 *  - This role may not see deals (403): the no-access state.
 *  - An outage or any other failure: the error state, never an empty list.
 * A session that ended is left to the shell, which already redirects.
 */
export async function loadDeals(): Promise<DealsState> {
  const result = await apiGet(listPath({ tab: "outbound", status: null, q: "" }), DealListResponseSchema);
  switch (result.kind) {
    case "ok":
      return { status: "ready", data: result.data };
    case "failed":
      if (result.code === "forbidden") return { status: "noAccess" };
      return { status: "error", lastRefreshedAt: null };
    case "unavailable":
    case "unauthenticated":
      return { status: "error", lastRefreshedAt: null };
  }
}
