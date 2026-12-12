import type { BrandRequest, BrandRequestStatus, BrandRevocation } from "@melp/contracts/draft";

/** Message keys (namespace Brand) explaining why a call showed or changed nothing. */
export { failureKey, listFailureKey, type FailureKey } from "../../lib/api/failure";

/** Statuses still waiting on someone: Melp's review, or the partner's revision. */
const OPEN: ReadonlySet<BrandRequestStatus> = new Set(["submitted", "changes_requested"]);

export type RequestCounts = Readonly<{ open: number; approved: number; stopUse: number }>;

/** The figures above the tabs, counted from the requests the API returned. */
export function requestCounts(items: readonly BrandRequest[]): RequestCounts {
  return {
    open: items.filter((r) => OPEN.has(r.status)).length,
    approved: items.filter((r) => r.status === "approved").length,
    stopUse: items.filter((r) => r.status === "revoked").length,
  };
}

const DAY_MS = 86_400_000;

/** Where a stop-use deadline stands on `today` (a calendar day, YYYY-MM-DD). */
export type StopUse = Readonly<{ kind: "due"; daysLeft: number }> | Readonly<{ kind: "passed" }>;

/** Whole calendar days from `today` to the stop-use day; the day itself counts as due (0 days left). */
export function stopUseState(revocation: BrandRevocation, today: string): StopUse {
  const days = Math.round((Date.parse(`${revocation.stopUseBy}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);
  return days < 0 ? { kind: "passed" } : { kind: "due", daysLeft: days };
}

/** Today's calendar day in the member's own time zone, as YYYY-MM-DD. */
export function localDay(now: Date): string {
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export type StepState = "done" | "current" | "waiting" | "blocked";
export type StepId = "submitted" | "review" | "decision";
export type Step = Readonly<{ id: StepId; state: StepState }>;

/**
 * The three steps every request goes through. A decision that asks for
 * changes, declines or was later revoked shows as blocked, never as done.
 */
export function reviewSteps(request: BrandRequest): readonly Step[] {
  const waiting = request.decision.state === "waiting";
  return [
    { id: "submitted", state: "done" },
    { id: "review", state: waiting ? "current" : "done" },
    { id: "decision", state: decisionStep(request) },
  ];
}

function decisionStep(request: BrandRequest): StepState {
  switch (request.status) {
    case "submitted":
      return "waiting";
    case "approved":
      return "done";
    default:
      return "blocked";
  }
}

/** A request newly sent goes first, as the list is newest first; one it revises keeps its place. */
export function addRequest(items: readonly BrandRequest[], next: BrandRequest): BrandRequest[] {
  return [next, ...items.filter((r) => r.id !== next.id)];
}
