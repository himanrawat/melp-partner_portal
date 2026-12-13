import type { DealDetail, DealListResponse, DealSummary, Protection } from "@melp/contracts";

const MS_PER_DAY = 86_400_000;

/** Message keys (namespace Deals) explaining why a request did not go through. */
export { failureKey, listFailureKey, type FailureKey } from "../../lib/api/failure";

/**
 * Where an active protection term stands at `now`. The end date is the API's
 * (deal policy and business calendar); this only measures the time to it.
 */
export function protectionLeft(
  protection: Protection,
  now: Date,
): Readonly<{ daysLeft: number; elapsed: number }> | null {
  if (protection.state !== "active" || protection.startedAt === null || protection.endsAt === null) return null;
  const start = Date.parse(protection.startedAt);
  const end = Date.parse(protection.endsAt);
  const remaining = Math.max(0, end - now.getTime());
  const span = Math.max(1, end - start);
  return {
    daysLeft: Math.ceil(remaining / MS_PER_DAY),
    elapsed: Math.min(1, Math.max(0, (now.getTime() - start) / span)),
  };
}

export type ExtensionView = "available" | "requested" | "granted" | "denied" | "unavailable";

/**
 * What the extension control says: the API's extension state and whether it
 * permits a request now. The counts are shown as given; the portal draws no
 * policy conclusion from them.
 */
export function extensionView(protection: Protection, canExtend: boolean): ExtensionView {
  if (protection.extension === null) return "unavailable";
  const { state } = protection.extension;
  if (state === "requested") return "requested";
  if (canExtend) return "available";
  if (state === "denied" || state === "granted") return state;
  return "unavailable";
}

export type StepState = "done" | "current" | "waiting" | "blocked";
export type StepId = "submission" | "review" | "workspace";
export type Step = Readonly<{ id: StepId; state: StepState; detail: string }>;

/** Submission, review and workspace creation as three separate steps; a referral has no workspace step. */
export function progressSteps(deal: DealDetail): readonly Step[] {
  const submission: Step =
    deal.submission.state === "received"
      ? { id: "submission", state: "done", detail: "received" }
      : { id: "submission", state: "blocked", detail: "info_requested" };
  const review: Step = { id: "review", state: reviewState(deal.review.state), detail: deal.review.state };
  if (deal.kind === "referral") return [submission, review];
  return [
    submission,
    review,
    { id: "workspace", state: workspaceState(deal.workspace.state), detail: deal.workspace.state },
  ];
}

function reviewState(state: DealDetail["review"]["state"]): StepState {
  switch (state) {
    case "accepted":
      return "done";
    case "in_review":
      return "current";
    case "rejected":
    case "conflict":
      return "blocked";
    default:
      return "waiting";
  }
}

function workspaceState(state: Extract<DealDetail, { kind: "deal" }>["workspace"]["state"]): StepState {
  switch (state) {
    case "ready":
      return "done";
    case "available":
    case "creating":
      return "current";
    case "failed":
      return "blocked";
    default:
      return "waiting";
  }
}

export type NextAction = "addInfo" | "createWorkspace" | "extend" | "awaitReview" | "none";

/** The one thing to do next, from what the API permits; shown when there is no activity yet. */
export function nextAction(deal: DealDetail): NextAction {
  if (deal.actions.addInfo) return "addInfo";
  if (deal.kind === "deal" && deal.actions.createWorkspace) return "createWorkspace";
  if (deal.kind === "deal" && deal.actions.extend) return "extend";
  if (deal.review.state === "waiting" || deal.review.state === "in_review") return "awaitReview";
  return "none";
}

/** The list with one record's favorite flag changed, its tab counts kept in step. */
export function withFavorite(list: DealListResponse, id: string, favorite: boolean): DealListResponse {
  const item = list.items.find((d) => d.id === id);
  if (item === undefined || item.favorite === favorite) return list;
  const step = favorite ? 1 : -1;
  return {
    ...list,
    items: list.items.map((d) => (d.id === id ? { ...d, favorite } : d)),
    counts: { ...list.counts, favorites: Math.max(0, list.counts.favorites + step) },
  };
}

/** A detail's row as the list shows it, so a change made on the detail shows when going back. */
export function toSummary(deal: DealDetail): DealSummary {
  const protectionEndsAt = deal.kind === "deal" ? deal.protection.endsAt : null;
  return {
    id: deal.id,
    kind: deal.kind,
    direction: deal.direction,
    favorite: deal.favorite,
    company: deal.company,
    title: deal.title,
    status: deal.status,
    protectionEndsAt,
    owner: deal.owner,
    updatedAt: deal.updatedAt,
  };
}

/** A per-record map without one record's entry. */
export function without<V>(map: Readonly<Record<string, V>>, id: string): Readonly<Record<string, V>> {
  return Object.fromEntries(Object.entries(map).filter(([key]) => key !== id));
}
