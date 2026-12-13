import type { CourseSummary } from "@melp/contracts/draft";
import type { ApiResult } from "../../lib/api/result";

/** Message key (namespace Enablement) explaining why a call showed or changed nothing. */
export type FailureKey = "failSession" | "failDenied" | "failNotFound" | "failConflict" | "failUnavailable";

/** Why a completion was not recorded: a failed call, or a reply that did not confirm the course as completed. */
export type CompletionFailure = FailureKey | "failUnconfirmed";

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

/** For a list read (all courses, all certifications): no single course was asked for, so a 404 is an outage. */
export function listFailureKey(result: Exclude<ApiResult<unknown>, { kind: "ok" }>): FailureKey {
  const key = failureKey(result);
  return key === "failNotFound" ? "failUnavailable" : key;
}

/**
 * Only an ended session hides the whole page. A denial on one course's
 * lessons or completion stays with that course: the list and its progress
 * come from a separate read, which says on its own if access to it ended.
 */
export function sessionEnded(key: FailureKey): boolean {
  return key === "failSession";
}

/** Courses in the two groups the page shows: required first, then recommended, each in the API's order. */
export function groupCourses(
  items: readonly CourseSummary[],
): Readonly<{ required: readonly CourseSummary[]; recommended: readonly CourseSummary[] }> {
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

/** The completion reply confirms what was asked: the same course, now completed. */
export function confirmsCompletion(requestedId: string, reply: CourseSummary): boolean {
  return reply.id === requestedId && reply.status === "completed";
}
