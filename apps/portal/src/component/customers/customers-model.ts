import type { ApiResult } from "../../lib/api/result";

/** Message key (namespace Customers) explaining why a read showed nothing. */
export type FailureKey = "failSession" | "failDenied" | "failNotFound" | "failUnavailable";

export function failureKey(result: Exclude<ApiResult<unknown>, { kind: "ok" }>): FailureKey {
  if (result.kind === "unauthenticated") return "failSession";
  if (result.kind === "unavailable") return "failUnavailable";
  if (result.status === 403) return "failDenied";
  if (result.status === 404) return "failNotFound";
  return "failUnavailable";
}


/** For a list read: no single customer was asked for, so a 404 is treated as an outage. */
export function listFailureKey(result: Exclude<ApiResult<unknown>, { kind: "ok" }>): FailureKey {
  const key = failureKey(result);
  return key === "failNotFound" ? "failUnavailable" : key;
}
