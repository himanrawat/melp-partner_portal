"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { GraduationCap } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CourseListResponse } from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { useFocusRecovery } from "../layout/use-focus-recovery";
import { CertificationsSection, type CertificationsRead } from "./certifications-section";
import { CourseDetail, type Completion, type ContentRead } from "./course-detail";
import { CourseList } from "./course-list";
import type { EnablementApi } from "./enablement-api";
import { failureKey, replaceCourse, type FailureKey } from "./enablement-model";
import { BackButton, HEADING, Placeholder, Problem } from "./enablement-parts";

export type EnablementViewProps = Readonly<{
  /** null: no enablement source yet (before backend phase B-8); the page explains what will appear. */
  api: EnablementApi | null;
  /** The member's role takes part in onboarding, so the "finish setup" next step can link to Partner setup. */
  setupLink: boolean;
}>;

/** Enablement and certification (docs/PHASES.md, UI-8). */
export function EnablementView({ api, setupLink }: EnablementViewProps) {
  if (api === null) return <NotConnected />;
  return <Connected api={api} setupLink={setupLink} />;
}

type CoursesRead =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; list: CourseListResponse }>
  | Readonly<{ status: "failed"; failure: FailureKey }>;

/** The open course lives in the URL (?course=…), so it can be linked to and Back works. */
function useOpenCourse(): [string | null, (id: string | null) => void] {
  const id = useSearchParams().get("course");
  const open = (next: string | null) => {
    window.history.pushState(null, "", next === null ? window.location.pathname : `?${new URLSearchParams({ course: next }).toString()}`);
  };
  return [id === "" ? null : id, open];
}

function Connected({ api, setupLink }: Readonly<{ api: EnablementApi; setupLink: boolean }>) {
  const t = useTranslations("Enablement");
  const [openId, open] = useOpenCourse();
  const [courses, setCourses] = useState<CoursesRead>({ status: "loading" });
  const [coursesAttempt, setCoursesAttempt] = useState(0);
  const [certifications, setCertifications] = useState<CertificationsRead>({ status: "loading" });
  const [certAttempt, setCertAttempt] = useState(0);
  const [contents, setContents] = useState<Readonly<Record<string, ContentRead>>>({});
  const [completion, setCompletion] = useState<Readonly<{ id: string; state: Completion }> | null>(null);

  useEffect(() => {
    let live = true;
    void api.courses().then((result) => {
      if (!live) return;
      setCourses(result.kind === "ok" ? { status: "ready", list: result.data } : { status: "failed", failure: failureKey(result) });
    });
    return () => {
      live = false;
    };
  }, [api, coursesAttempt]);

  useEffect(() => {
    let live = true;
    void api.certifications().then((result) => {
      if (!live) return;
      setCertifications(result.kind === "ok" ? { status: "ready", data: result.data } : { status: "failed", failure: failureKey(result) });
    });
    return () => {
      live = false;
    };
  }, [api, certAttempt]);

  /*
   * A course opened by a card, a link or Back reads its lessons once for this
   * visit. No entry means the read is under way; a failed read is kept until
   * Try again drops it, which reads it again. A read left behind when the
   * course closes is ignored and started afresh next time.
   */
  const content = openId === null ? undefined : contents[openId];
  useEffect(() => {
    if (openId === null || content !== undefined) return;
    let live = true;
    void api.content(openId).then((result) => {
      if (!live) return;
      const next: ContentRead = result.kind === "ok" ? { status: "ready", content: result.data } : { status: "failed", failure: failureKey(result) };
      setContents((c) => ({ ...c, [openId]: next }));
    });
    return () => {
      live = false;
    };
  }, [api, openId, content]);

  /* Focus follows the view: the course heading when one opens, the course list heading when it closes. */
  const shown = useRef(openId);
  useEffect(() => {
    if (shown.current === openId) return;
    shown.current = openId;
    document.getElementById(openId === null ? HEADING.courses : HEADING.course)?.focus();
  }, [openId]);
  useFocusRecovery(openId === null ? HEADING.courses : HEADING.course);

  const retryCourses = () => {
    setCourses({ status: "loading" });
    setCoursesAttempt((n) => n + 1);
  };
  const retryCertifications = () => {
    setCertifications({ status: "loading" });
    setCertAttempt((n) => n + 1);
    document.getElementById(HEADING.certifications)?.focus();
  };

  /**
   * Marks the course complete. Success replaces it in the list (and asks for
   * its lessons and the certifications again, which it may have changed); a
   * failure leaves everything as it was and says why.
   */
  const complete = async (id: string) => {
    setCompletion({ id, state: { status: "saving" } });
    const result = await api.complete(id);
    if (result.kind !== "ok") {
      setCompletion({ id, state: { status: "failed", failure: failureKey(result) } });
      return;
    }
    setCourses((read) => (read.status === "ready" ? { status: "ready", list: { ...read.list, items: replaceCourse(read.list.items, result.data) } } : read));
    setCompletion({ id, state: { status: "done" } });
    setContents((c) => Object.fromEntries(Object.entries(c).filter(([key]) => key !== id)));
    setCertAttempt((n) => n + 1);
  };

  if (openId !== null) {
    const back = () => open(null);
    if (courses.status !== "ready") {
      return (
        <div className="grid max-w-3xl gap-3">
          <BackButton onBack={back} />
          {/* tabIndex -1: focus moves here when the course opens; it is not a tab stop */}
          <h2 id={HEADING.course} tabIndex={-1} className="text-[17px] font-semibold">{courses.status === "loading" ? t("loadingCourse") : t("courseFailedTitle")}</h2>
          {courses.status === "loading" ? <Placeholder label={t("loadingCourse")} tall /> : <Problem failure={courses.failure} kept={null} onRetry={retryCourses} />}
        </div>
      );
    }
    const course = courses.list.items.find((c) => c.id === openId);
    if (course === undefined) {
      return (
        <div className="grid max-w-3xl gap-3">
          <BackButton onBack={back} />
          <h2 id={HEADING.course} tabIndex={-1} className="text-[17px] font-semibold">{t("courseFailedTitle")}</h2>
          <Problem failure="failNotFound" kept={null} />
        </div>
      );
    }
    const retryContent = () => setContents((c) => Object.fromEntries(Object.entries(c).filter(([key]) => key !== openId)));
    const state = completion?.id === openId ? completion.state : { status: "idle" as const };
    return (
      <CourseDetail
        course={course}
        content={content ?? { status: "loading" }}
        onRetryContent={retryContent}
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
          <h2 id={HEADING.courses} tabIndex={-1} className="text-[15px] font-semibold">{t("coursesTitle")}</h2>
          <Placeholder label={t("loadingCourses")} tall />
        </Land>
      )}
      {courses.status === "failed" && (
        <Land i={1} className="cb-pane grid gap-3 p-5" aria-labelledby={HEADING.courses}>
          <h2 id={HEADING.courses} tabIndex={-1} className="text-[15px] font-semibold">{t("coursesTitle")}</h2>
          <Problem failure={courses.failure} kept={null} onRetry={() => {
            retryCourses();
            document.getElementById(HEADING.courses)?.focus();
          }} />
        </Land>
      )}
      {courses.status === "ready" && <CourseList list={courses.list} onOpen={open} setupLink={setupLink} />}
      <CertificationsSection read={certifications} onRetry={retryCertifications} />
    </div>
  );
}

/** Before B-8: what the page will hold. No course, progress or certificate is shown. */
function NotConnected() {
  const t = useTranslations("Enablement");
  return (
    <Land i={1} className="cb-pane grid max-w-3xl gap-3 p-6 max-sm:p-5" aria-labelledby={HEADING.courses}>
      <span className="cb-well grid h-10 w-10 place-items-center rounded-xl"><GraduationCap size={19} strokeWidth={1.6} aria-hidden="true" /></span>
      <h2 id={HEADING.courses} className="text-[17px] font-semibold tracking-[-0.015em]">{t("notConnectedTitle")}</h2>
      <p className="cb-muted text-[13.5px] leading-relaxed">{t("whatItHolds")}</p>
      <p className="text-[13.5px] leading-relaxed">{t("notConnectedBody")}</p>
    </Land>
  );
}
