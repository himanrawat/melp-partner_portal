"use client";

import { CheckCircle2, Circle, ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CourseContent, CourseSummary, Lesson } from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { CourseMeta } from "./course-list";
import { RetryButton } from "../state/retry-button";
import { StatePanel } from "../state/state-panel";
import type { CompletionFailure, FailureKey } from "./enablement-model";
import {
  BackButton,
  CourseStatusBadge,
  Freshness,
  HEADING,
  Placeholder,
  Problem,
  ProgressLine,
  StaleNotice,
} from "./enablement-parts";

export type ContentRead =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; content: CourseContent; stale?: FailureKey }>
  | Readonly<{ status: "failed"; failure: FailureKey }>;

export type Completion =
  | Readonly<{ status: "idle" }>
  | Readonly<{ status: "saving" }>
  | Readonly<{ status: "failed"; failure: CompletionFailure }>
  | Readonly<{ status: "done" }>;

type Props = Readonly<{
  /** From the course list: shown whatever happens to the content read, so completion is never lost from view. */
  course: CourseSummary;
  content: ContentRead;
  onRetryContent: () => void;
  /** A quiet refresh of the course or its lessons failed: what is shown is from the last read that worked. */
  stale: FailureKey | null;
  onRetryStale: () => void;
  completion: Completion;
  onComplete: () => void;
  onBack: () => void;
}>;

/**
 * One course: its status and progress from the course list, then its lessons
 * from a separate read. A content failure leaves the status and progress in
 * place (docs/PHASES.md, Screens: course failure keeps completion state).
 */
export function CourseDetail({
  course,
  content,
  onRetryContent,
  stale,
  onRetryStale,
  completion,
  onComplete,
  onBack,
}: Props) {
  const t = useTranslations("Enablement");
  const tCommon = useTranslations("Common");
  return (
    <div className="grid gap-4 max-sm:gap-3">
      <BackButton onBack={onBack} />
      {stale !== null && (
        <Land immediate className="cb-pane p-5 max-sm:p-4">
          <StaleNotice failure={stale} onRetry={onRetryStale} />
        </Land>
      )}
      <Land immediate className="cb-pane grid gap-3 p-5 max-sm:p-4" aria-labelledby={HEADING.course}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          {/* tabIndex -1: focus moves here when the course opens; it is not a tab stop */}
          <h2 id={HEADING.course} tabIndex={-1} className="text-[18px] font-semibold tracking-[-0.015em]" dir="auto">
            {course.title}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {course.required && <span className="cb-muted text-[12px] font-semibold">{t("required")}</span>}
            <CourseStatusBadge status={course.status} />
          </div>
        </div>
        <p className="cb-muted max-w-2xl text-[13.5px] leading-relaxed" dir="auto">
          {course.summary}
        </p>
        <div className="max-w-md">
          <ProgressLine
            done={course.lessonsDone}
            total={course.lessonsTotal}
            label={t("lessonsProgress", { done: course.lessonsDone, total: course.lessonsTotal })}
          />
        </div>
        <CourseMeta course={course} />
        <CompletionStatus completion={completion} />
      </Land>

      <Land
        i={1}
        className="cb-pane grid gap-3 p-5 max-sm:p-4"
        aria-label={t("lessonsTitle")}
        aria-busy={content.status === "loading"}
      >
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold">{t("lessonsTitle")}</h3>
          {content.status === "ready" && <Freshness at={content.content.refreshedAt} />}
        </header>
        {content.status === "loading" && <Placeholder label={t("loadingLessons")} />}
        {content.status === "failed" && (
          <StatePanel
            kind={content.failure === "failDenied" ? "noAccess" : "loadFailed"}
            size="compact"
            headingLevel={3}
            live
            title={t("lessonsFailedTitle")}
            description={`${t(content.failure)} ${t("progressKept")}`}
            actions={<RetryButton label={tCommon("retry")} onRetry={onRetryContent} />}
          />
        )}
        {content.status === "ready" && (
          <>
            <ol className="grid">
              {content.content.lessons.map((lesson) => (
                <LessonRow key={lesson.id} lesson={lesson} />
              ))}
            </ol>
            {content.content.canComplete && course.status !== "completed" && completion.status !== "done" && (
              <CompleteAction completion={completion} onComplete={onComplete} />
            )}
          </>
        )}
      </Land>
    </div>
  );
}

function LessonRow({ lesson }: Readonly<{ lesson: Lesson }>) {
  const t = useTranslations("Enablement");
  const Icon = lesson.done ? CheckCircle2 : Circle;
  const meta =
    lesson.minutes === null
      ? t(`kind_${lesson.kind}`)
      : `${t(`kind_${lesson.kind}`)} · ${t("minutes", { count: lesson.minutes })}`;
  return (
    <li className="flex items-start gap-3 border-t border-(--cb-line) py-3 first:border-t-0">
      <Icon
        size={18}
        strokeWidth={1.8}
        aria-hidden="true"
        className={`mt-0.5 flex-none ${lesson.done ? "text-(--cb-text)" : "cb-faint"}`}
      />
      <div className="grid min-w-0 flex-1 gap-0.5">
        <a
          href={lesson.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-fit items-center gap-1.5 text-[13.5px] font-semibold underline-offset-[3px] hover:underline"
          dir="auto"
        >
          {lesson.title}
          <ExternalLink size={13} aria-hidden="true" className="rtl:-scale-x-100" />
          <span className="sr-only">{t("opensInNewTab")}</span>
        </a>
        <span className="cb-faint text-[12px]">{meta}</span>
      </div>
      <span className="cb-muted text-[12px] font-semibold whitespace-nowrap">
        {lesson.done ? t("lessonDone") : t("lessonToDo")}
      </span>
    </li>
  );
}

/** Every lesson is done: the member confirms the course is complete. A failure says nothing changed. */
function CompleteAction({ completion, onComplete }: Readonly<{ completion: Completion; onComplete: () => void }>) {
  const t = useTranslations("Enablement");
  const saving = completion.status === "saving";
  return (
    <div className="grid gap-2 border-t border-(--cb-line) pt-3">
      <p className="cb-muted text-[13px]">{t("readyToComplete")}</p>
      {/* aria-disabled, not disabled: the button keeps focus while the change is sent */}
      <button
        type="button"
        className="m-btn m-btn-primary w-fit"
        aria-disabled={saving}
        onClick={() => !saving && onComplete()}
      >
        {saving ? t("completing") : t("markComplete")}
      </button>
      {completion.status === "failed" && <CompletionProblem failure={completion.failure} />}
    </div>
  );
}

/** Announces a completion that has just been recorded. */
function CompletionStatus({ completion }: Readonly<{ completion: Completion }>) {
  const t = useTranslations("Enablement");
  return (
    <p role="status" className="text-[13px] font-semibold empty:hidden">
      {completion.status === "done" ? t("completedNow") : ""}
    </p>
  );
}

/** Why a completion was not recorded. An outage while saving is not a failed read; an unconfirmed reply has had the course read again. */
function CompletionProblem({ failure }: Readonly<{ failure: CompletionFailure }>) {
  if (failure === "failUnconfirmed") return <Problem failure={failure} kept={null} />;
  return <Problem failure={failure === "failUnavailable" ? "failSaveUnavailable" : failure} kept="nothingChanged" />;
}
