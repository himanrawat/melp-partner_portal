import type { QuoteDetail } from "@melp/contracts/draft";

/** Message keys (namespace Quotes) explaining why a request did not go through. */
export { failureKey, listFailureKey, type FailureKey } from "../../lib/api/failure";

export type StepState = "done" | "current" | "waiting" | "blocked" | "stopped";
export type StepId = "request" | "decision" | "document" | "order";
export type Step = Readonly<{ id: StepId; state: StepState }>;

/** Statuses after which nothing more happens to the request. */
const ENDED: ReadonlySet<QuoteDetail["status"]> = new Set(["rejected", "withdrawn", "expired"]);

/**
 * The request, Melp finance's decision, the quote document and the manual
 * order as four separate steps. Only an approved quote has a document and an
 * order. Once the request ends, only the steps never reached stop: a
 * rejection still shows as finance's decision, and on an expired quote a
 * document or order already under way keeps its state. A withdrawal stops a
 * decision that had not been made, and keeps one that had.
 */
export function progressSteps(quote: QuoteDetail): readonly Step[] {
  const ended = ENDED.has(quote.status);
  const reached = (state: StepState): StepState => (ended && state === "waiting" ? "stopped" : state);
  let decision = decisionState(quote.decision.state);
  // a decision finance had not made stops; one it made (changes requested) stays on record
  if (quote.status === "withdrawn" && (quote.decision.state === "waiting" || quote.decision.state === "failed"))
    decision = "stopped";
  return [
    { id: "request", state: "done" },
    { id: "decision", state: decision },
    { id: "document", state: reached(documentState(quote)) },
    { id: "order", state: reached(orderState(quote)) },
  ];
}

function decisionState(state: QuoteDetail["decision"]["state"]): StepState {
  switch (state) {
    case "approved":
      return "done";
    case "waiting":
      return "current";
    default:
      // changes requested, rejected, or a decision that could not be recorded
      return "blocked";
  }
}

function documentState(quote: QuoteDetail): StepState {
  if (quote.decision.state !== "approved") return "waiting";
  switch (quote.document.state) {
    case "ready":
      return "done";
    case "failed":
      return "blocked";
    case "generating":
      return "current";
    default:
      // approved, but Melp has not started the document yet
      return "waiting";
  }
}

function orderState(quote: QuoteDetail): StepState {
  if (quote.decision.state !== "approved") return "waiting";
  switch (quote.order.state) {
    case "created":
      return "done";
    case "cancelled":
      return "blocked";
    case "pending":
      return "current";
    default:
      return "waiting";
  }
}

export type NextAction =
  | "reply"
  | "retryDocument"
  | "awaitDecision"
  | "awaitDocumentStart"
  | "awaitDocument"
  | "documentFailed"
  | "awaitOperator"
  | "awaitOrder"
  | "none";

/** What happens next, and who acts: the person's permitted action first, then what Melp is doing. */
export function nextAction(quote: QuoteDetail): NextAction {
  if (quote.actions.reply) return "reply";
  if (quote.actions.retryDocument) return "retryDocument";
  // an order Melp is already making goes on after the quote's validity ends
  if (quote.order.state === "pending") return "awaitOrder";
  // a document already being prepared goes on after the quote's validity ends
  if (quote.decision.state === "approved" && quote.document.state === "generating" && quote.order.state === "none")
    return "awaitDocument";
  if (ENDED.has(quote.status)) return "none";
  if (quote.decision.state === "waiting" || quote.decision.state === "failed") return "awaitDecision";
  if (quote.decision.state !== "approved" || quote.order.state !== "none") return "none";
  // approved, no order yet: the document comes first, then an operator creates the order
  switch (quote.document.state) {
    case "ready":
      return "awaitOperator";
    case "generating":
      return "awaitDocument";
    case "none":
      return "awaitDocumentStart";
    default:
      // failed, and this person may not ask for it again: Melp follows it up
      return "documentFailed";
  }
}
