import { describe, expect, it } from "vitest";
import {
  CertificationSchema,
  CourseContentSchema,
  CourseListResponseSchema,
  CourseSummarySchema,
} from "./enablement.js";

const AT = "2026-12-12T09:00:00Z";
const ID = (n: number) => `6f1a2b3c-4d5e-4f60-8a1b-${String(n).padStart(12, "0")}`;
const course = {
  id: ID(1),
  title: "Sample course",
  summary: "What it covers.",
  required: true,
  status: "in_progress",
  lessonsDone: 1,
  lessonsTotal: 3,
  minutes: 40,
  dueOn: "2027-01-10",
  completedAt: null,
};

describe("CourseSummarySchema", () => {
  it("accepts each status with progress that fits it", () => {
    expect(CourseSummarySchema.safeParse(course).success).toBe(true);
    expect(CourseSummarySchema.safeParse({ ...course, status: "not_started", lessonsDone: 0 }).success).toBe(true);
    expect(
      CourseSummarySchema.safeParse({ ...course, status: "completed", lessonsDone: 3, completedAt: AT }).success,
    ).toBe(true);
    expect(CourseSummarySchema.safeParse({ ...course, lessonsDone: 3 }).success).toBe(true);
  });

  it("refuses progress that contradicts the status", () => {
    expect(CourseSummarySchema.safeParse({ ...course, status: "not_started" }).success).toBe(false);
    expect(CourseSummarySchema.safeParse({ ...course, status: "completed", completedAt: AT }).success).toBe(false);
    expect(CourseSummarySchema.safeParse({ ...course, status: "completed", lessonsDone: 3 }).success).toBe(false);
    expect(CourseSummarySchema.safeParse({ ...course, completedAt: AT }).success).toBe(false);
    expect(CourseSummarySchema.safeParse({ ...course, lessonsDone: 4 }).success).toBe(false);
  });
});

describe("CourseListResponseSchema", () => {
  it("gives the next step exactly when no course is assigned", () => {
    expect(
      CourseListResponseSchema.safeParse({ items: [], noCourses: "await_approval", refreshedAt: AT }).success,
    ).toBe(true);
    expect(CourseListResponseSchema.safeParse({ items: [], noCourses: null, refreshedAt: AT }).success).toBe(false);
    expect(
      CourseListResponseSchema.safeParse({ items: [course], noCourses: "none_assigned", refreshedAt: AT }).success,
    ).toBe(false);
    expect(
      CourseListResponseSchema.safeParse({ items: [course, course], noCourses: null, refreshedAt: AT }).success,
    ).toBe(false);
  });
});

describe("CourseContentSchema", () => {
  const lesson = {
    id: "l1",
    title: "Sample lesson",
    kind: "video",
    minutes: 10,
    done: true,
    url: "https://learn.example/l1",
  };

  it("allows completion only once every lesson is done", () => {
    expect(
      CourseContentSchema.safeParse({ id: ID(1), lessons: [lesson], canComplete: true, refreshedAt: AT }).success,
    ).toBe(true);
    expect(
      CourseContentSchema.safeParse({
        id: ID(1),
        lessons: [{ ...lesson, done: false }],
        canComplete: true,
        refreshedAt: AT,
      }).success,
    ).toBe(false);
  });

  it("refuses lesson links that are not HTTPS", () => {
    expect(
      CourseContentSchema.safeParse({
        id: ID(1),
        lessons: [{ ...lesson, url: "javascript:alert(1)" }],
        canComplete: false,
        refreshedAt: AT,
      }).success,
    ).toBe(false);
    expect(
      CourseContentSchema.safeParse({
        id: ID(1),
        lessons: [{ ...lesson, url: "http://learn.example/l1" }],
        canComplete: false,
        refreshedAt: AT,
      }).success,
    ).toBe(false);
  });
});

describe("CertificationSchema", () => {
  const earned = {
    id: ID(5),
    name: "Sample certification",
    status: "earned",
    coursesDone: 2,
    coursesTotal: 2,
    earnedOn: "2026-11-01",
    expiresOn: "2027-11-01",
    certificate: { state: "ready", url: "https://files.example/c.pdf" },
  };

  it("accepts earned, expired and in-progress certifications", () => {
    expect(CertificationSchema.safeParse(earned).success).toBe(true);
    expect(
      CertificationSchema.safeParse({ ...earned, status: "expired", certificate: { state: "failed" } }).success,
    ).toBe(true);
    expect(
      CertificationSchema.safeParse({
        ...earned,
        status: "in_progress",
        coursesDone: 1,
        earnedOn: null,
        expiresOn: null,
        certificate: null,
      }).success,
    ).toBe(true);
  });

  it("keeps the certificate and dates to an earned certification", () => {
    expect(CertificationSchema.safeParse({ ...earned, status: "in_progress" }).success).toBe(false);
    expect(CertificationSchema.safeParse({ ...earned, certificate: null }).success).toBe(false);
    expect(CertificationSchema.safeParse({ ...earned, status: "expired", expiresOn: null }).success).toBe(false);
    expect(CertificationSchema.safeParse({ ...earned, expiresOn: "2026-10-01" }).success).toBe(false);
  });

  it("refuses an earned or expired certification with courses still to do", () => {
    expect(CertificationSchema.safeParse({ ...earned, coursesDone: 0 }).success).toBe(false);
    expect(
      CertificationSchema.safeParse({ ...earned, status: "expired", coursesDone: 1, certificate: { state: "failed" } })
        .success,
    ).toBe(false);
  });
});
