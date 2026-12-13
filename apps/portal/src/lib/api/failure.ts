import type { ApiResult } from "./result";

/**
 * Why a request did not go through, as a message key. Each feature's message
 * namespace defines these keys with its own wording.
 */
export type FailureKey =
  "failSession" | "failDenied" | "failConflict" | "failInvalid" | "failNotFound" | "failUnavailable";

export function failureKey(result: Exclude<ApiResult<unknown>, { kind: "ok" }>): FailureKey {
  if (result.kind === "unauthenticated") return "failSession";
  if (result.kind === "unavailable") return "failUnavailable";
  switch (result.status) {
    case 400:
    case 422:
      return "failInvalid";
    case 403:
      return "failDenied";
    case 404:
      return "failNotFound";
    case 409:
      return "failConflict";
    default:
      return "failUnavailable";
  }
}

/**
 * For a list read: no single record was asked for, so a 404 says nothing
 * about one record; it is treated as an outage.
 */
export function listFailureKey(result: Exclude<ApiResult<unknown>, { kind: "ok" }>): FailureKey {
  const key = failureKey(result);
  return key === "failNotFound" ? "failUnavailable" : key;
}

/**
 * The list failure to show after a new one: a lost session or access stays
 * in force until a list read succeeds, so a later outage on retry does not
 * bring back rows, counts or actions that access no longer covers.
 */
export function nextListFailure(current: FailureKey | null, next: FailureKey): FailureKey {
  const lost = current === "failSession" || current === "failDenied";
  return lost && next !== "failSession" && next !== "failDenied" ? current : next;
}

/** The session ended or access was withdrawn: the view stops showing what that access covered. */
export function accessLost(key: FailureKey): boolean {
  return key === "failSession" || key === "failDenied";
}
