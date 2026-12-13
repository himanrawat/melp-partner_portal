"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import type { CourseContent, CourseListResponse } from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { accessLost } from "../../lib/api/failure";
import type { ApiResult } from "../../lib/api/result";
import { useFocusRecovery } from "../layout/use-focus-recovery";
import { RetryButton } from "../state/retry-button";
import { StatePanel } from "../state/state-panel";
import { CertificationsSection, type CertificationsRead } from "./certifications-section";
import { CourseDetail, type Completion, type ContentRead } from "./course-detail";
import { CourseList } from "./course-list";
import type { EnablementApi } from "./enablement-api";
import {
  confirmsCompletion,
  failureKey,
  listFailureKey,
  replaceCourse,
  sessionEnded,
  type FailureKey,
} from "./enablement-model";
import { BackButton, HEADING, Placeholder, StaleNotice } from "./enablement-parts";

export type EnablementViewProps = Readonly<{
  /** null: no enablement source yet (before backend phase B-8); the page explains what will appear. */
  api: EnablementApi | null;
}>;

/** Enablement and certification (docs/PHASES.md, UI-8). */
export function EnablementView({ api }: EnablementViewProps) {
  if (api === null) return <NotConnected />;
  return <Connected api={api} />;
}

type CoursesRead =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; list: CourseListResponse; stale?: FailureKey }>
  | Readonly<{ status: "failed"; failure: FailureKey }>;

/** The lessons read for one course. Reads for a course that is no longer open are dropped. */
type OpenContent = Readonly<{ id: string; read: ContentRead }>;

/**
 * Coming back to the page (from a lesson tab, say) reads courses, lessons and
 * certifications again without clearing them. Focus and visibility often fire
 * together; a second refresh within this gap is skipped.
 */
const REFRESH_GAP_MS = 2000;

/** The open course lives in the URL (?course=…), so it can be linked to and Back works. */
function useOpenCourse(): [string | null, (id: string | null) => void] {
  const id = useSearchParams().get("course");
  const open = (next: string | null) => {
    window.history.pushState(
      null,
      "",
      next === null ? window.location.pathname : `?${new URLSearchParams({ course: next }).toString()}`,
    );
  };
  return [id === "" ? null : id, open];
}

/** The read without its stale mark, for a retry that keeps what is shown. */
function fresh<T extends Readonly<{ status: string; stale?: FailureKey }>>(read: T): T {
  return read.stale === undefined ? read : { ...read, stale: undefined };
}

/** Why a lessons reply can't be shown: a failed call, or lessons for a course other than the one asked for. */
function contentFailure(id: string, result: ApiResult<CourseContent>): FailureKey | null {
  if (result.kind !== "ok") return failureKey(result);
  return result.data.id === id ? null : "failUnavailable";
}

/**
 * A read failed for a reason other than lost access: a read already on screen
 * stays, marked stale so the page says the refresh failed; a loading read
 * shows the failure.
 */
type StaleableRead =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; stale?: FailureKey }>
  | Readonly<{ status: "failed"; failure: FailureKey }>;

function afterFailure<R extends StaleableRead>(current: R, failure: FailureKey): R {
  // both results are members of R's union: the same ready read with a stale mark, or its failed variant
  return (current.status === "ready" ? { ...current, stale: failure } : { status: "failed", failure }) as R;
}

function Connected({ api }: Readonly<{ api: EnablementApi }>) {
  const t = useTranslations("Enablement");
  const tCommon = useTranslations("Common");
  const [openId, open] = useOpenCourse();
  const [courses, setCourses] = useState<CoursesRead>({ status: "loading" });
  const [certifications, setCertifications] = useState<CertificationsRead>({ status: "loading" });
  const [content, setContent] = useState<OpenContent | null>(null);
  /** Each course's completion on its own, so a reply for one course never changes another's saving state. */
  const [completions, setCompletions] = useState<Readonly<Record<string, Completion>>>({});
  const setCompletion = useCallback(
    (id: string, state: Completion) => setCompletions((all) => ({ ...all, [id]: state })),
    [],
  );
  /** Set when any read or change finds the session ended or access withdrawn: nothing else is shown until Try again. */
  const [lost, setLost] = useState<FailureKey | null>(null);

  /*
   * Every reply checks it is still wanted: `generation` moves on when access is
   * lost, so replies sent before then are dropped; `latest` numbers each read,
   * so an older reply never replaces a newer one; `openRef` drops lessons for
   * a course that has since closed.
   */
  const generation = useRef(0);
  const latest = useRef({ courses: 0, certifications: 0, content: 0 });
  const openRef = useRef(openId);
  const lastRefresh = useRef(0);

  const loseAccess = useCallback((failure: FailureKey) => {
    generation.current += 1;
    setLost(failure);
    setCourses({ status: "loading" });
    setCertifications({ status: "loading" });
    setContent(null);
    setCompletions({});
  }, []);

  const readCourses = useCallback(() => {
    const gen = generation.current;
    const seq = ++latest.current.courses;
    void api.courses().then((result) => {
      if (gen !== generation.current) return;
      const failure = result.kind === "ok" ? null : listFailureKey(result);
      // lost access counts from any reply, however old: nothing it covered stays on screen
      if (failure !== null && accessLost(failure)) {
        loseAccess(failure);
        return;
      }
      if (seq !== latest.current.courses) return;
      if (result.kind === "ok") setCourses({ status: "ready", list: result.data });
      else if (failure !== null) setCourses((current) => afterFailure(current, failure));
    });
  }, [api, loseAccess]);

  const readCertifications = useCallback(() => {
    const gen = generation.current;
    const seq = ++latest.current.certifications;
    void api.certifications().then((result) => {
      if (gen !== generation.current) return;
      const failure = result.kind === "ok" ? null : listFailureKey(result);
      if (failure !== null && accessLost(failure)) {
        loseAccess(failure);
        return;
      }
      if (seq !== latest.current.certifications) return;
      if (result.kind === "ok") setCertifications({ status: "ready", data: result.data });
      else if (failure !== null) setCertifications((current) => afterFailure(current, failure));
    });
  }, [api, loseAccess]);

  const readContent = useCallback(
    (id: string) => {
      const gen = generation.current;
      const seq = ++latest.current.content;
      void api.content(id).then((result) => {
        if (gen !== generation.current) return;
        const failure = contentFailure(id, result);
        if (failure !== null && sessionEnded(failure)) {
          loseAccess(failure);
          return;
        }
        if (seq !== latest.current.content || openRef.current !== id) return;
        if (failure === null && result.kind === "ok") {
          setContent({ id, read: { status: "ready", content: result.data } });
          return;
        }
        if (failure === null) return;
        // a denial removes lessons already shown, as access to them has ended; any other failure keeps them, marked stale
        setContent((current) => ({
          id,
          read:
            current?.id === id && failure !== "failDenied"
              ? afterFailure(current.read, failure)
              : { status: "failed", failure },
        }));
      });
    },
    [api, loseAccess],
  );

  /* after a completion: the lessons are read again only if that course is still the one open, so another course's read is not superseded */
  const readOpenContent = useCallback(
    (id: string) => {
      if (openRef.current === id) readContent(id);
    },
    [readContent],
  );

  useEffect(() => {
    readCourses();
    readCertifications();
  }, [readCourses, readCertifications]);

  /* Opening a course, by a card, a link or Back, always reads its lessons afresh: progress may have moved in a lesson tab. */
  useEffect(() => {
    openRef.current = openId;
    if (openId !== null) readContent(openId);
  }, [openId, readContent]);

  /* Back on the page: read everything again quietly, keeping what is shown if a read fails. */
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible" || lost !== null) return;
      const now = Date.now();
      if (now - lastRefresh.current < REFRESH_GAP_MS) return;
      lastRefresh.current = now;
      readCourses();
      readCertifications();
      if (openRef.current !== null) readContent(openRef.current);
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [lost, readCourses, readCertifications, readContent]);

  /*
   * Focus follows the view: the course heading when one opens (including a
   * course opened by a link, so `shown` starts empty), the course list heading
   * when it closes.
   */
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (shown.current === openId) return;
    shown.current = openId;
    document.getElementById(openId === null ? HEADING.courses : HEADING.course)?.focus();
  }, [openId]);
  const viewHeading = openId === null ? HEADING.courses : HEADING.course;
  useFocusRecovery(lost === null ? viewHeading : HEADING.access);

  const focusLater = (id: string) => window.requestAnimationFrame(() => document.getElementById(id)?.focus());

  const retryCourses = () => {
    setCourses({ status: "loading" });
    readCourses();
    focusLater(viewHeading);
  };
  const retryCertifications = () => {
    setCertifications({ status: "loading" });
    readCertifications();
    focusLater(HEADING.certifications);
  };
  const retryContent = () => {
    if (openId === null) return;
    setContent({ id: openId, read: { status: "loading" } });
    readContent(openId);
  };
  /** Try again after a quiet refresh failed: what is shown stays while everything is read again. */
  const retryStale = () => {
    setCourses(fresh);
    setCertifications(fresh);
    setContent((current) => (current === null ? null : { ...current, read: fresh(current.read) }));
    readCourses();
    readCertifications();
    if (openId !== null) readContent(openId);
  };
  /** After lost access: every read starts again from loading. */
  const retryAccess = () => {
    setLost(null);
    readCourses();
    readCertifications();
    if (openId !== null) readContent(openId);
    focusLater(viewHeading);
  };

  /**
   * Marks the course complete. A reply that confirms it replaces the course in
   * the list and reads its lessons and the certifications again, which it may
   * have changed. Any other reply leaves the course as it was and says why; a
   * reply that does not confirm the completion reads the course again too.
   */
  const complete = async (id: string) => {
    if (completions[id]?.status === "saving") return;
    const gen = generation.current;
    setCompletion(id, { status: "saving" });
    const result = await api.complete(id);
    if (gen !== generation.current) return;
    if (result.kind !== "ok") {
      const failure = failureKey(result);
      if (sessionEnded(failure)) loseAccess(failure);
      else setCompletion(id, { status: "failed", failure });
      return;
    }
    if (!confirmsCompletion(id, result.data)) {
      setCompletion(id, { status: "failed", failure: "failUnconfirmed" });
      readCourses();
      readOpenContent(id);
      return;
    }
    setCourses((read) =>
      read.status === "ready"
        ? { status: "ready", list: { ...read.list, items: replaceCourse(read.list.items, result.data) } }
        : read,
    );
    setCompletion(id, { status: "done" });
    // a list read sent before the completion would bring the old status back: a new read supersedes it
    readCourses();
    readOpenContent(id);
    readCertifications();
  };

  if (lost !== null) {
    return (
      <Land immediate className="cb-pane grid max-w-3xl gap-4 p-6 max-sm:p-5" aria-labelledby={HEADING.access}>
        <StatePanel
          kind="noAccess"
          live
          headingId={HEADING.access}
          focusableHeading
          title={t("accessLostTitle")}
          description={t(lost)}
          actions={<RetryButton label={tCommon("retry")} onRetry={retryAccess} />}
        />
      </Land>
    );
  }

  if (openId !== null) {
    const back = () => open(null);
    const course = courses.status === "ready" ? courses.list.items.find((c) => c.id === openId) : undefined;
    if (courses.status !== "ready" || course === undefined) {
      return (
        <div className="grid max-w-3xl gap-3">
          <BackButton onBack={back} />
          <CourseUnavailable read={courses} onRetry={retryCourses} />
        </div>
      );
    }
    const state = completions[openId] ?? { status: "idle" as const };
    return (
      <CourseDetail
        course={course}
        content={content?.id === openId ? content.read : { status: "loading" }}
        onRetryContent={retryContent}
        stale={
          (content?.id === openId && content.read.status === "ready" ? content.read.stale : undefined) ??
          courses.stale ??
          null
        }
        onRetryStale={retryStale}
        completion={state}
        onComplete={() => void complete(openId)}
        onBack={back}
      />
    );
  }

  return (
    <div className="grid gap-4 max-sm:gap-3">
      {courses.status === "loading" && (
        <Land i={1} className="cb-pane grid gap-4 p-5" aria-labelledby={HEADING.courses} aria-busy="true">
          {/* tabIndex -1: focus returns here from a course; it is not a tab stop */}
          <h2 id={HEADING.courses} tabIndex={-1} className="text-[15px] font-semibold">
            {t("coursesTitle")}
          </h2>
          <Placeholder label={t("loadingCourses")} tall />
        </Land>
      )}
      {courses.status === "failed" && (
        <Land i={1} className="cb-pane p-6 max-sm:p-5" aria-labelledby={HEADING.courses}>
          <StatePanel
            kind="loadFailed"
            live
            headingId={HEADING.courses}
            focusableHeading
            title={t("coursesFailedTitle")}
            description={t(courses.failure)}
            actions={<RetryButton label={tCommon("retry")} onRetry={retryCourses} />}
          />
        </Land>
      )}
      {courses.status === "ready" && courses.stale !== undefined && (
        <Land immediate className="cb-pane p-5 max-sm:p-4">
          <StaleNotice failure={courses.stale} onRetry={retryStale} />
        </Land>
      )}
      {courses.status === "ready" && <CourseList list={courses.list} onOpen={open} />}
      <CertificationsSection read={certifications} onRetry={retryCertifications} onRetryStale={retryStale} />
    </div>
  );
}

/** The open course while the list loads, after it failed, or when it holds no such course. */
function CourseUnavailable({ read, onRetry }: Readonly<{ read: CoursesRead; onRetry: () => void }>) {
  const t = useTranslations("Enablement");
  const tCommon = useTranslations("Common");
  if (read.status === "loading") {
    return (
      <>
        {/* tabIndex -1: focus moves here when the course opens; it is not a tab stop */}
        <h2 id={HEADING.course} tabIndex={-1} className="text-[17px] font-semibold">
          {t("loadingCourse")}
        </h2>
        <Placeholder label={t("loadingCourse")} tall />
      </>
    );
  }
  if (read.status === "failed") {
    return (
      <Land immediate className="cb-pane p-6 max-sm:p-5" aria-labelledby={HEADING.course}>
        <StatePanel
          kind="loadFailed"
          live
          headingId={HEADING.course}
          focusableHeading
          title={t("courseFailedTitle")}
          description={t(read.failure)}
          actions={<RetryButton label={tCommon("retry")} onRetry={onRetry} />}
        />
      </Land>
    );
  }
  return (
    <Land immediate className="cb-pane p-6 max-sm:p-5" aria-labelledby={HEADING.course}>
      <StatePanel
        kind="notFound"
        headingId={HEADING.course}
        focusableHeading
        title={t("courseFailedTitle")}
        description={t("failNotFound")}
      />
    </Land>
  );
}

/** Before B-8: what the page will hold. No course, progress or certificate is shown. */
function NotConnected() {
  const t = useTranslations("Enablement");
  return (
    <Land i={1} className="mx-auto grid w-full max-w-3xl gap-4 py-6" aria-labelledby={HEADING.courses}>
      <StatePanel
        kind="empty"
        headingId={HEADING.courses}
        title={t("notConnectedTitle")}
        description={t("whatItHolds")}
      />
      <p className="text-center text-[13.5px] leading-relaxed">{t("notConnectedBody")}</p>
    </Land>
  );
}
