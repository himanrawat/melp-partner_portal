import type { CourseSummary } from "@melp/contracts/draft";
import type { ApiResult } from "../../lib/api/result";

/** Message key (namespace Enablement) explaining why a call showed or changed nothing. */
export type FailureKey = "failSession" | "failDenied" | "failNotFound" | "failConflict" | "failUnavailable";

export function failureKey(result: Exclude<ApiResult<unknown>, { kind: "ok" }>): FailureKey {
  if (result.kind === "unauthenticated") return "failSession";
  if (result.kind === "unavailable") return "failUnavailable";
  switch (result.status) {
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

/** Courses in the two groups the page shows: required first, then recommended, each in the API's order. */
export function groupCourses(items: readonly CourseSummary[]): Readonly<{ required: readonly CourseSummary[]; recommended: readonly CourseSummary[] }> {
  return { required: items.filter((c) => c.required), recommended: items.filter((c) => !c.required) };
}

/** Required courses completed, of all required ones. */
export function requiredProgress(items: readonly CourseSummary[]): Readonly<{ done: number; total: number }> {
  const required = items.filter((c) => c.required);
  return { done: required.filter((c) => c.status === "completed").length, total: required.length };
}

/** A course after a successful completion replaces the one the list held; the others stay as they were. */
export function replaceCourse(items: readonly CourseSummary[], next: CourseSummary): CourseSummary[] {
  return items.map((c) => (c.id === next.id ? next : c));
}
