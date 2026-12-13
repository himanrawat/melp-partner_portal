import { describe, expect, it } from "vitest";
import type { CourseSummary } from "@melp/contracts/draft";
import { confirmsCompletion, failureKey, groupCourses, replaceCourse, requiredProgress } from "./enablement-model";

const course = (id: string, required: boolean, status: CourseSummary["status"]): CourseSummary => ({
  id,
  title: id,
  summary: "s",
  required,
  status,
  lessonsDone: status === "completed" ? 2 : 0,
  lessonsTotal: 2,
  minutes: null,
  dueOn: null,
  completedAt: status === "completed" ? "2026-12-01T00:00:00Z" : null,
});

describe("failureKey", () => {
  it("says why a call showed or changed nothing", () => {
    expect(failureKey({ kind: "unauthenticated" })).toBe("failSession");
    expect(failureKey({ kind: "failed", status: 403, code: "forbidden" })).toBe("failDenied");
    expect(failureKey({ kind: "failed", status: 404, code: "not_found" })).toBe("failNotFound");
    expect(failureKey({ kind: "failed", status: 409, code: "conflict" })).toBe("failConflict");
    expect(failureKey({ kind: "unavailable" })).toBe("failUnavailable");
  });
});

describe("courses", () => {
  const items = [course("a", false, "not_started"), course("b", true, "completed"), course("c", true, "in_progress")];

  it("groups required courses first, keeping the API's order", () => {
    const groups = groupCourses(items);
    expect(groups.required.map((c) => c.id)).toEqual(["b", "c"]);
    expect(groups.recommended.map((c) => c.id)).toEqual(["a"]);
  });

  it("counts only required courses toward required progress", () => {
    expect(requiredProgress(items)).toEqual({ done: 1, total: 2 });
    expect(requiredProgress([])).toEqual({ done: 0, total: 0 });
  });

  it("replaces only the completed course", () => {
    const next = replaceCourse(items, course("c", true, "completed"));
    expect(next.map((c) => c.status)).toEqual(["not_started", "completed", "completed"]);
  });
});

describe("confirmsCompletion", () => {
  it("accepts only the requested course, completed", () => {
    expect(confirmsCompletion("a", course("a", true, "completed"))).toBe(true);
    expect(confirmsCompletion("a", course("b", true, "completed"))).toBe(false);
    expect(confirmsCompletion("a", course("a", true, "in_progress"))).toBe(false);
  });
});
