import type { AffiliateLink } from "@melp/contracts/draft";

/** Message keys (namespace Affiliates) explaining why a call showed or changed nothing. */
export { accessLost, failureKey, listFailureKey, nextListFailure, type FailureKey } from "../../lib/api/failure";

export type LinkTotals = Readonly<{
  active: number;
  /** Links whose figures are in the sums below; the others have none yet or failed. */
  counted: number;
  total: number;
  clicks: number;
  signUps: number;
  conversions: number;
}>;

/** Sums over the links that have figures. A link with none adds nothing, and is not counted as zero. */
export function linkTotals(items: readonly AffiliateLink[]): LinkTotals {
  let clicks = 0;
  let signUps = 0;
  let conversions = 0;
  let counted = 0;
  for (const link of items) {
    if (link.performance.state !== "ready") continue;
    counted += 1;
    clicks += link.performance.clicks;
    signUps += link.performance.signUps;
    conversions += link.performance.conversions;
  }
  return {
    active: items.filter((l) => l.status === "active").length,
    counted,
    total: items.length,
    clicks,
    signUps,
    conversions,
  };
}

/** A newly created link goes first, as the list is newest first. */
export function addLink(items: readonly AffiliateLink[], next: AffiliateLink): AffiliateLink[] {
  return [next, ...items.filter((l) => l.id !== next.id)];
}
