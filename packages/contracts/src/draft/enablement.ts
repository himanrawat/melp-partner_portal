import { z } from "zod";

/*
 * DRAFT — Enablement and certification (docs/PHASES.md, Module map row 8;
 * built in B-8 with courses, `training_completion` and certifications, which
 * also completes the onboarding training gate). The UI track (UI-8) builds
 * against these shapes with fixtures. Not part of the published OpenAPI
 * document.
 *
 * Endpoints the portal expects (scoped to the signed-in member in the active
 * organization; docs/PHASES.md API row "GET /courses, POST
 * /courses/:id/complete, GET /certifications"):
 *   GET  /courses                  → CourseListResponse
 *   GET  /courses/:id              → CourseContent
 *   POST /courses/:id/complete     {} → CourseSummary
 *   GET  /certifications           → CertificationsResponse
 *
 * A member sees the content assigned to them and their own completion; Melp
 * program admins publish material in the admin app. Completion lives in the
 * course list, apart from the content, so a course whose content cannot be
 * read still shows how far the member got.
 */

const Timestamp = z.iso.datetime({ offset: true });
const Day = z.iso.date();
const HttpsUrl = z.url({ protocol: /^https$/ });

/** Each record once: ids are React keys and links in the portal. */
const uniqueIds = (items: readonly Readonly<{ id: string }>[]) => new Set(items.map((i) => i.id)).size === items.length;

export const CourseStatusSchema = z.enum(["not_started", "in_progress", "completed"]);
export type CourseStatus = z.infer<typeof CourseStatusSchema>;

/** One assigned course and the member's completion of it. */
export const CourseSummarySchema = z
  .strictObject({
    id: z.uuid(),
    title: z.string().min(1),
    summary: z.string().min(1),
    /** Required by the program (the onboarding training gate counts these), or recommended. */
    required: z.boolean(),
    status: CourseStatusSchema,
    /** Lessons the member has finished, of all the course's lessons. */
    lessonsDone: z.int().min(0),
    lessonsTotal: z.int().min(1),
    /** Estimated time for the whole course, when Melp gives one. */
    minutes: z.int().min(1).nullable(),
    /** The day Melp asks for it to be done by, when it sets one. */
    dueOn: Day.nullable(),
    completedAt: Timestamp.nullable(),
  })
  .refine((c) => c.lessonsDone <= c.lessonsTotal, {
    message: "no more lessons done than the course has",
  })
  .refine((c) => (c.status === "completed") === (c.completedAt !== null), {
    message: "only a completed course has a completion time",
  })
  .refine((c) => c.status !== "not_started" || c.lessonsDone === 0, {
    message: "a course not started has no lessons done",
  })
  .refine((c) => c.status !== "completed" || c.lessonsDone === c.lessonsTotal, {
    // in progress may have every lesson done: the course is then ready to be marked complete
    message: "a completed course has every lesson done",
  });
export type CourseSummary = z.infer<typeof CourseSummarySchema>;

/** Why there is no course to show, and what the member does next. */
export const NoCoursesReasonSchema = z.enum([
  /** The partner application or agreement isn't finished yet. */
  "finish_onboarding",
  /** Melp is reviewing the application; courses are assigned on approval. */
  "await_approval",
  /** Nothing is assigned to this member's role and track right now. */
  "none_assigned",
]);
export type NoCoursesReason = z.infer<typeof NoCoursesReasonSchema>;

/** GET /courses — every assigned course, required first. */
export const CourseListResponseSchema = z
  .strictObject({
    items: z.array(CourseSummarySchema).refine(uniqueIds, { message: "each course once" }),
    /** Set exactly when there is no course: the next step the member is shown. */
    noCourses: NoCoursesReasonSchema.nullable(),
    refreshedAt: Timestamp,
  })
  .refine((list) => (list.items.length === 0) === (list.noCourses !== null), {
    message: "a reason is given exactly when no course is assigned",
  });
export type CourseListResponse = z.infer<typeof CourseListResponseSchema>;

export const LessonSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  kind: z.enum(["video", "reading", "quiz"]),
  minutes: z.int().min(1).nullable(),
  done: z.boolean(),
  /** Where the lesson is, opened in a new tab; HTTPS only. */
  url: HttpsUrl,
});
export type Lesson = z.infer<typeof LessonSchema>;

/** GET /courses/:id — the course's lessons, and whether the member may mark it complete now. */
export const CourseContentSchema = z
  .strictObject({
    id: z.uuid(),
    lessons: z.array(LessonSchema).min(1).refine(uniqueIds, { message: "each lesson once" }),
    /** The API's decision: every lesson done and the course not yet complete. */
    canComplete: z.boolean(),
    refreshedAt: Timestamp,
  })
  .refine((c) => !c.canComplete || c.lessons.every((l) => l.done), {
    message: "a course can be completed only once every lesson is done",
  });
export type CourseContent = z.infer<typeof CourseContentSchema>;

/** The certificate document for an earned certification. */
export const CertificateSchema = z.discriminatedUnion("state", [
  /** Being made. */
  z.strictObject({ state: z.literal("pending") }),
  /** A signed, expiring HTTPS link to the certificate. */
  z.strictObject({ state: z.literal("ready"), url: HttpsUrl }),
  /** Could not be made; Melp is retrying. The certification stands. */
  z.strictObject({ state: z.literal("failed") }),
]);
export type Certificate = z.infer<typeof CertificateSchema>;

export const CertificationStatusSchema = z.enum(["in_progress", "earned", "expired"]);
export type CertificationStatus = z.infer<typeof CertificationStatusSchema>;

export const CertificationSchema = z
  .strictObject({
    id: z.uuid(),
    name: z.string().min(1),
    status: CertificationStatusSchema,
    /** Required courses done toward it, of all it needs. */
    coursesDone: z.int().min(0),
    coursesTotal: z.int().min(1),
    earnedOn: Day.nullable(),
    /** The day it lapses, when it does. */
    expiresOn: Day.nullable(),
    /** Only for an earned or expired certification. */
    certificate: CertificateSchema.nullable(),
  })
  .refine((c) => c.coursesDone <= c.coursesTotal, {
    message: "no more courses done than it needs",
  })
  .refine((c) => c.status === "in_progress" || c.coursesDone === c.coursesTotal, {
    message: "an earned or expired certification had every course it needs done",
  })
  .refine((c) => (c.status === "in_progress") === (c.earnedOn === null), {
    message: "an earned or expired certification has the day it was earned",
  })
  .refine((c) => (c.status === "in_progress") === (c.certificate === null), {
    message: "a certificate exists only once the certification was earned",
  })
  .refine((c) => c.status !== "expired" || c.expiresOn !== null, {
    message: "an expired certification has the day it lapsed",
  })
  .refine((c) => c.earnedOn === null || c.expiresOn === null || c.earnedOn < c.expiresOn, {
    message: "a certification lapses after it is earned",
  });
export type Certification = z.infer<typeof CertificationSchema>;

/** GET /certifications — the member's own. */
export const CertificationsResponseSchema = z.strictObject({
  items: z.array(CertificationSchema).refine(uniqueIds, { message: "each certification once" }),
  refreshedAt: Timestamp,
});
export type CertificationsResponse = z.infer<typeof CertificationsResponseSchema>;
