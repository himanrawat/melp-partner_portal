"use client";

import { useId, useMemo, useState } from "react";
import { FlaskConical } from "lucide-react";
import type { CourseSummary } from "@melp/contracts/draft";
import { DEV_FIXTURE_MARKER } from "../../components/home/fixtures/actions";
import type { ApiResult } from "../../lib/api/result";
import { SelectMenu } from "../form/select-menu";
import type { EnablementApi } from "./enablement-api";
import { EnablementView, type EnablementViewProps } from "./enablement-view";
import { sample, type EnablementSample, type SampleId } from "./fixtures/enablement";

type Mode = "real" | SampleId | "loading";
type Failure = "none" | "courses" | "content" | "certifications" | "complete" | "conflict" | "session";

const MODES: readonly { id: Mode; label: string }[] = [
  { id: "real", label: "Real account" },
  { id: "sample", label: "Sample courses" },
  { id: "all_done", label: "Required done" },
  { id: "finish_onboarding", label: "Finish onboarding" },
  { id: "await_approval", label: "Awaiting approval" },
  { id: "none_assigned", label: "None assigned" },
  { id: "loading", label: "Loading" },
];
const FAILURES: readonly { id: Failure; label: string }[] = [
  { id: "none", label: "Calls work" },
  { id: "courses", label: "Courses fail" },
  { id: "content", label: "Lessons fail" },
  { id: "certifications", label: "Certifications fail" },
  { id: "complete", label: "Completion fails" },
  { id: "conflict", label: "Completion conflicts" },
  { id: "session", label: "Session ends" },
];

/** Simulated network time, so loading states are visible. */
const LATENCY_MS = 600;
const settle = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), LATENCY_MS));
const never = <T,>() => new Promise<T>(() => undefined);
type Call = "courses" | "content" | "certifications" | "complete";
type Refusal = Exclude<ApiResult<never>, { kind: "ok" }>;

/** The failure the chosen switch puts on one call, or null when that call works. */
function failureFor(failure: Failure, call: Call): Refusal | null {
  if (failure === "session") return { kind: "unauthenticated" };
  if (failure === "conflict") return call === "complete" ? { kind: "failed", status: 409, code: "conflict" } : null;
  return failure === call ? { kind: "unavailable" } : null;
}

/** An in-memory stand-in for the B-8 endpoints; a completion changes the sample for this visit. */
function createDevApi(data: EnablementSample, failure: Failure, loading: boolean): EnablementApi {
  let items: CourseSummary[] = [...data.list.items];
  let contents = data.contents;
  const answer = <T,>(call: Call, value: () => T | null): Promise<ApiResult<T>> => {
    if (loading) return never();
    const failed = failureFor(failure, call);
    if (failed !== null) return settle(failed);
    const result = value();
    return settle(result === null ? { kind: "failed", status: 404, code: "not_found" } : { kind: "ok", data: result });
  };
  return {
    courses: () => answer("courses", () => ({ ...data.list, items, refreshedAt: new Date().toISOString() })),
    certifications: () => answer("certifications", () => data.certifications),
    content: (id) => answer("content", () => contents[id] ?? null),
    complete: (id) =>
      answer("complete", () => {
        const course = items.find((c) => c.id === id);
        if (course === undefined) return null;
        const done: CourseSummary = {
          ...course,
          status: "completed",
          lessonsDone: course.lessonsTotal,
          dueOn: null,
          completedAt: new Date().toISOString(),
        };
        items = items.map((c) => (c.id === id ? done : c));
        const content = contents[id];
        if (content !== undefined) contents = { ...contents, [id]: { ...content, canComplete: false } };
        return done;
      }),
  };
}

/**
 * Development only (the Enablement page never renders this in a production
 * build; CI checks the build for DEV_FIXTURE_MARKER): the real account,
 * sample courses and certifications, every required course done, each
 * reason for having no course, and loading, with switches that make one
 * call fail, make completion conflict, or end the session. English only,
 * like the other dev previews.
 */
export function EnablementDevPreview(props: EnablementViewProps) {
  const [mode, setMode] = useState<Mode>("real");
  const [failure, setFailure] = useState<Failure>("none");
  const ids = { mode: useId(), failure: useId() };
  const real = mode === "real";

  const api = useMemo(() => {
    if (mode === "real") return props.api;
    const data = sample(mode === "loading" ? "sample" : mode, new Date());
    return createDevApi(data, failure, mode === "loading");
  }, [mode, failure, props.api]);

  return (
    <div data-dev-fixture={real ? undefined : DEV_FIXTURE_MARKER}>
      <EnablementView key={`${mode}-${failure}`} {...props} api={api} />
      <aside
        aria-label="Development preview"
        className="fixed inset-e-4 bottom-23 z-80 flex flex-wrap items-center gap-2 rounded-3xl bg-(--m-float) px-3 py-2 shadow-[var(--m-shadow-pop),inset_0_0_0_1px_var(--m-line)] lg:inset-e-5 lg:bottom-5"
      >
        <FlaskConical size={15} strokeWidth={1.6} className="m-faint" aria-hidden="true" />
        <label htmlFor={ids.mode} className="m-faint text-[11px] font-bold tracking-[0.12em] uppercase">
          Dev state
        </label>
        <SelectMenu
          id={ids.mode}
          size="sm"
          className="w-48"
          options={MODES.map((m) => ({ value: m.id, label: m.label }))}
          value={mode}
          onChange={setMode}
        />
        <label htmlFor={ids.failure} className="sr-only">
          Call outcome
        </label>
        <SelectMenu
          id={ids.failure}
          size="sm"
          className="w-48"
          disabled={real}
          options={FAILURES.map((f) => ({ value: f.id, label: f.label }))}
          value={failure}
          onChange={setFailure}
        />
      </aside>
    </div>
  );
}
