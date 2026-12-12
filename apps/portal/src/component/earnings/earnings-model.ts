import type { ApiResult } from "../../lib/api/result";

/** Message key (namespace Earnings) explaining why a read showed nothing. */
export type FailureKey = "failSession" | "failDenied" | "failUnavailable";

/** A failure that hides every amount on the page, not only the section that met it. */
export type AccessLoss = Extract<FailureKey, "failSession" | "failDenied">;

/** No single record is ever asked for, so a 404 is treated as an outage. */
export function failureKey(result: Exclude<ApiResult<unknown>, { kind: "ok" }>): FailureKey {
  if (result.kind === "unauthenticated") return "failSession";
  if (result.kind === "failed" && result.status === 403) return "failDenied";
  return "failUnavailable";
}

export function isAccessLoss(failure: FailureKey): failure is AccessLoss {
  return failure === "failSession" || failure === "failDenied";
}
