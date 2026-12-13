import type {
  CertificationsResponse,
  CourseContent,
  CourseListResponse,
  CourseSummary,
  NoCoursesReason,
} from "@melp/contracts/draft";

/*
 * Development preview only (enablement-dev-preview.tsx); never imported by a
 * production page. Sample course titles and lessons on `.example` links;
 * none is Melp's published curriculum or a real certification.
 */

export type SampleId = "sample" | "all_done" | NoCoursesReason;

export type EnablementSample = Readonly<{
  list: CourseListResponse;
  contents: Readonly<Record<string, CourseContent>>;
  certifications: CertificationsResponse;
}>;

const DAY = 86_400_000;
const day = (now: Date, days: number) => new Date(now.getTime() + days * DAY).toISOString().slice(0, 10);
const at = (now: Date, days: number) => new Date(now.getTime() + days * DAY).toISOString();
const uuid = (n: number) => `9a7c3e51-2d4b-4f6a-8c1e-${String(n).padStart(12, "0")}`;
const lesson = (
  course: number,
  n: number,
  kind: "video" | "reading" | "quiz",
  done: boolean,
  minutes: number | null,
) => ({
  id: `c${course}-l${n}`,
  title: `Sample lesson ${n}`,
  kind,
  minutes,
  done,
  url: `https://learn.example/course-${course}/lesson-${n}`,
});

function courses(now: Date, allDone: boolean): CourseSummary[] {
  const doneAt = at(now, -4);
  return [
    {
      id: uuid(1),
      title: "Sample course: program basics",
      summary: "A sample required course about how the partner program works.",
      required: true,
      status: "completed",
      lessonsDone: 3,
      lessonsTotal: 3,
      minutes: 35,
      dueOn: null,
      completedAt: at(now, -20),
    },
    allDone
      ? {
          id: uuid(2),
          title: "Sample course: registering deals",
          summary: "A sample required course about registering deals and referrals.",
          required: true,
          status: "completed",
          lessonsDone: 4,
          lessonsTotal: 4,
          minutes: 50,
          dueOn: null,
          completedAt: doneAt,
        }
      : {
          id: uuid(2),
          title: "Sample course: registering deals",
          summary: "A sample required course about registering deals and referrals.",
          required: true,
          status: "in_progress",
          lessonsDone: 4,
          lessonsTotal: 4,
          minutes: 50,
          dueOn: day(now, 10),
          completedAt: null,
        },
    {
      id: uuid(3),
      title: "Sample course: product overview",
      summary: "A sample required course with a short product tour.",
      required: true,
      status: allDone ? "completed" : "in_progress",
      lessonsDone: allDone ? 3 : 1,
      lessonsTotal: 3,
      minutes: null,
      dueOn: allDone ? null : day(now, 24),
      completedAt: allDone ? doneAt : null,
    },
    {
      id: uuid(4),
      title: "Sample course: advanced demos",
      summary: "A sample recommended course for running customer demos.",
      required: false,
      status: "not_started",
      lessonsDone: 0,
      lessonsTotal: 5,
      minutes: 90,
      dueOn: null,
      completedAt: null,
    },
  ];
}

function contents(allDone: boolean): Record<string, CourseContent> {
  const refreshedAt = new Date().toISOString();
  return {
    [uuid(1)]: {
      id: uuid(1),
      canComplete: false,
      refreshedAt,
      lessons: [lesson(1, 1, "video", true, 10), lesson(1, 2, "reading", true, 15), lesson(1, 3, "quiz", true, 10)],
    },
    [uuid(2)]: {
      id: uuid(2),
      canComplete: !allDone,
      refreshedAt,
      lessons: [
        lesson(2, 1, "video", true, 12),
        lesson(2, 2, "reading", true, null),
        lesson(2, 3, "video", true, 18),
        lesson(2, 4, "quiz", true, 10),
      ],
    },
    [uuid(3)]: {
      id: uuid(3),
      canComplete: false,
      refreshedAt,
      lessons: [
        lesson(3, 1, "video", true, null),
        lesson(3, 2, "reading", allDone, null),
        lesson(3, 3, "quiz", allDone, null),
      ],
    },
    [uuid(4)]: {
      id: uuid(4),
      canComplete: false,
      refreshedAt,
      lessons: [1, 2, 3, 4, 5].map((n) => lesson(4, n, n === 5 ? "quiz" : "video", false, 18)),
    },
  };
}

function certifications(now: Date, allDone: boolean): CertificationsResponse {
  return {
    refreshedAt: now.toISOString(),
    items: [
      allDone
        ? {
            id: uuid(101),
            name: "Sample certification",
            status: "earned",
            coursesDone: 3,
            coursesTotal: 3,
            earnedOn: day(now, -4),
            expiresOn: day(now, 361),
            certificate: { state: "pending" },
          }
        : {
            id: uuid(101),
            name: "Sample certification",
            status: "in_progress",
            coursesDone: 1,
            coursesTotal: 3,
            earnedOn: null,
            expiresOn: null,
            certificate: null,
          },
      {
        id: uuid(102),
        name: "Sample earlier certification",
        status: "earned",
        coursesDone: 2,
        coursesTotal: 2,
        earnedOn: day(now, -200),
        expiresOn: day(now, 165),
        certificate: { state: "ready", url: "https://files.example/sample-certificate.pdf" },
      },
      {
        id: uuid(103),
        name: "Sample lapsed certification",
        status: "expired",
        coursesDone: 2,
        coursesTotal: 2,
        earnedOn: day(now, -500),
        expiresOn: day(now, -135),
        certificate: { state: "failed" },
      },
    ],
  };
}

export function sample(id: SampleId, now: Date): EnablementSample {
  const refreshedAt = now.toISOString();
  if (id === "finish_onboarding" || id === "await_approval" || id === "none_assigned") {
    return {
      list: { items: [], noCourses: id, refreshedAt },
      contents: {},
      certifications: { items: [], refreshedAt },
    };
  }
  const allDone = id === "all_done";
  return {
    list: { items: courses(now, allDone), noCourses: null, refreshedAt },
    contents: contents(allDone),
    certifications: certifications(now, allDone),
  };
}
