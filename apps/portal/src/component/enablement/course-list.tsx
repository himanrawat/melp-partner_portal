"use client";

import { useTranslations } from "next-intl";
import type { CourseListResponse, CourseSummary, NoCoursesReason } from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { Link } from "../../i18n/navigation";
import { settingsHref } from "../../components/shell/nav";
import { useDateFormat } from "../format/use-date-format";
import { StatePanel } from "../state/state-panel";
import type { StateKind } from "../state/state-kind";
import { groupCourses, requiredProgress } from "./enablement-model";
import { CourseStatusBadge, Freshness, HEADING, ProgressLine } from "./enablement-parts";

/** The assigned courses, required first, each opening its own view. */
export function CourseList({ list, onOpen, setupLink }: Readonly<{ list: CourseListResponse; onOpen: (id: string) => void; setupLink: boolean }>) {
  const t = useTranslations("Enablement");
  if (list.noCourses !== null) return <NoCourses reason={list.noCourses} setupLink={setupLink} />;
  const groups = groupCourses(list.items);
  const required = requiredProgress(list.items);
  return (
    <Land i={1} className="cb-pane grid gap-5 p-5 max-sm:p-4" aria-labelledby={HEADING.courses}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        {/* tabIndex -1: focus returns here from a course; it is not a tab stop */}
        <h2 id={HEADING.courses} tabIndex={-1} className="text-[15px] font-semibold">{t("coursesTitle")}</h2>
        <Freshness at={list.refreshedAt} />
      </header>
      {required.total > 0 && (
        <div className="max-w-md">
          <ProgressLine done={required.done} total={required.total} label={t("requiredProgress", { done: required.done, total: required.total })} />
        </div>
      )}
      <CourseGroup title={t("groupRequired")} courses={groups.required} onOpen={onOpen} />
      <CourseGroup title={t("groupRecommended")} courses={groups.recommended} onOpen={onOpen} />
    </Land>
  );
}

function CourseGroup({ title, courses, onOpen }: Readonly<{ title: string; courses: readonly CourseSummary[]; onOpen: (id: string) => void }>) {
  if (courses.length === 0) return null;
  return (
    <section className="grid gap-2.5" aria-label={title}>
      <h3 className="cb-muted text-[12px] font-semibold">{title}</h3>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {courses.map((course) => <CourseCard key={course.id} course={course} onOpen={onOpen} />)}
      </ul>
    </section>
  );
}

function CourseCard({ course, onOpen }: Readonly<{ course: CourseSummary; onOpen: (id: string) => void }>) {
  const t = useTranslations("Enablement");
  return (
    <li className="cb-well grid content-start gap-3 rounded-2xl p-4">
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-[14px] font-semibold leading-snug" dir="auto">{course.title}</h4>
        <CourseStatusBadge status={course.status} />
      </div>
      <p className="cb-muted text-[12.5px] leading-relaxed" dir="auto">{course.summary}</p>
      <ProgressLine done={course.lessonsDone} total={course.lessonsTotal} label={t("lessonsProgress", { done: course.lessonsDone, total: course.lessonsTotal })} />
      <CourseMeta course={course} />
      <button type="button" className="m-btn w-fit" onClick={() => onOpen(course.id)}>
        {t(`open_${course.status}`)}<span className="sr-only">: {course.title}</span>
      </button>
    </li>
  );
}

/** Time, due day or completion day: what the API gave, nothing invented. */
export function CourseMeta({ course }: Readonly<{ course: CourseSummary }>) {
  const t = useTranslations("Enablement");
  const fmt = useDateFormat();
  const parts: string[] = [];
  if (course.minutes !== null) parts.push(t("minutes", { count: course.minutes }));
  if (course.completedAt !== null) parts.push(t("completedOn", { date: fmt.day(course.completedAt) }));
  else if (course.dueOn !== null) parts.push(t("dueOn", { date: fmt.calendarDay(course.dueOn) }));
  if (parts.length === 0) return null;
  return (
    <ul className="cb-faint flex flex-wrap gap-x-3 gap-y-0.5 text-[12px]">
      {parts.map((part) => <li key={part}>{part}</li>)}
    </ul>
  );
}

/** Each reason drawn as the state it is: a step the member can take, a review under way, or nothing assigned. */
const NO_COURSES_KIND: Readonly<Record<NoCoursesReason, StateKind>> = {
  finish_onboarding: "locked",
  await_approval: "pending",
  none_assigned: "empty",
};

/**
 * No course to show: the API's reason, and the next step it means. `setupLink`:
 * this member's role takes part in onboarding, so Partner setup is theirs to open.
 */
function NoCourses({ reason, setupLink }: Readonly<{ reason: NoCoursesReason; setupLink: boolean }>) {
  const t = useTranslations("Enablement");
  const setup = reason === "finish_onboarding";
  const description = (
    <>
      <p>{t(`noCourses_${reason}`)}</p>
      {setup && !setupLink && <p>{t("setupByAdmin")}</p>}
    </>
  );
  const action = setup && setupLink ? <Link href={settingsHref("setup")} className="m-btn m-btn-primary w-fit">{t("openSetup")}</Link> : undefined;
  return (
    <Land i={1} className="cb-pane max-w-3xl p-6 max-sm:p-5" aria-labelledby={HEADING.courses}>
      <StatePanel kind={NO_COURSES_KIND[reason]} layout="split" headingId={HEADING.courses} focusableHeading title={t("noCoursesTitle")} description={description} actions={action} />
    </Land>
  );
}
