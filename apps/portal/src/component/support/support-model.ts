import type { SupportCase, SupportCaseStatus } from "@melp/contracts/draft";

/** Message keys (namespace Support) explaining why a call showed or changed nothing. */
export { accessLost, failureKey, listFailureKey, nextListFailure, type FailureKey } from "../../lib/api/failure";

export type CaseTotals = Readonly<{
  /** Open or in progress: with Melp. */
  withMelp: number;
  /** Melp asked the partner for something. */
  waiting: number;
  /** Resolved or closed. */
  done: number;
}>;

const BUCKET: Readonly<Record<SupportCaseStatus, keyof CaseTotals>> = {
  open: "withMelp",
  in_progress: "withMelp",
  waiting_on_partner: "waiting",
  resolved: "done",
  closed: "done",
};

export function caseTotals(items: readonly SupportCase[]): CaseTotals {
  const totals = { withMelp: 0, waiting: 0, done: 0 };
  for (const item of items) totals[BUCKET[item.status]] += 1;
  return totals;
}

/** A newly sent case goes first, as the list is newest activity first. */
export function addCase(items: readonly SupportCase[], next: SupportCase): SupportCase[] {
  return [next, ...items.filter((c) => c.id !== next.id)];
}

export type StepId = "received" | "working" | "resolved";
/** `action`: the partner's turn (Melp is waiting on them). */
export type StepState = "done" | "current" | "action" | "waiting";
export type Step = Readonly<{ id: StepId; state: StepState }>;

/** Where a case stands, as three steps: received, Melp working on it, resolved. */
export function caseSteps(status: SupportCaseStatus): readonly Step[] {
  switch (status) {
    case "open":
    case "in_progress":
      return [
        { id: "received", state: "done" },
        { id: "working", state: "current" },
        { id: "resolved", state: "waiting" },
      ];
    case "waiting_on_partner":
      return [
        { id: "received", state: "done" },
        { id: "working", state: "action" },
        { id: "resolved", state: "waiting" },
      ];
    case "resolved":
    case "closed":
      return [
        { id: "received", state: "done" },
        { id: "working", state: "done" },
        { id: "resolved", state: "done" },
      ];
  }
}
