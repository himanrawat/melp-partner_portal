import "server-only";
import { OnboardingResponseSchema, type OnboardingResponse } from "@melp/contracts";
import { apiGet } from "../../lib/api/server";

/**
 * The onboarding record as a page holds it. `ready` with `data: null`: the
 * API refused it, so later gates are unknown and never shown as done.
 */
export type OnboardingState =
  | Readonly<{ status: "ready"; data: OnboardingResponse | null }>
  | Readonly<{ status: "error"; lastRefreshedAt: string | null }>;

/**
 * The organization's onboarding from GET /onboarding (ADR 0011, ADR 0013),
 * read on the server for every page that shows it (the onboarding modal,
 * Home, Settings › Workspace, Earnings), so all of them show the same thing.
 *  - The endpoint answers: its record.
 *  - Refused: no record; later gates show as unknown, never as done.
 *  - An outage: the error state.
 * A session that ended is left to the shell, which already redirects.
 */
export async function loadOnboarding(): Promise<OnboardingState> {
  const result = await apiGet("/onboarding", OnboardingResponseSchema);
  switch (result.kind) {
    case "ok":
      return { status: "ready", data: result.data };
    case "unavailable":
      return { status: "error", lastRefreshedAt: null };
    case "failed":
    case "unauthenticated":
      return { status: "ready", data: null };
  }
}
