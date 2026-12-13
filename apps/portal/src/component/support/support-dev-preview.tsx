"use client";

import { useId, useMemo, useState } from "react";
import { FlaskConical } from "lucide-react";
import type { SupportCase } from "@melp/contracts/draft";
import { DEV_FIXTURE_MARKER } from "../../components/home/fixtures/actions";
import type { ApiResult } from "../../lib/api/result";
import { SelectMenu } from "../form/select-menu";
import type { SupportApi } from "./support-api";
import { SupportView, type SupportViewProps } from "./support-view";
import { sample, type SampleId } from "./fixtures/support";

type Mode = "real" | SampleId | "loading";
type Failure = "none" | "read" | "create" | "refused" | "session";

const MODES: readonly { id: Mode; label: string }[] = [
  { id: "real", label: "Real account" },
  { id: "sample", label: "Sample cases" },
  { id: "no_cases", label: "No cases yet" },
  { id: "cannot_create", label: "Cannot open a case" },
  { id: "no_extras", label: "Email only" },
  { id: "loading", label: "Loading" },
];
const FAILURES: readonly { id: Failure; label: string }[] = [
  { id: "none", label: "Calls work" },
  { id: "read", label: "Cases fail" },
  { id: "create", label: "Send fails" },
  { id: "refused", label: "Send refused" },
  { id: "session", label: "Session ends" },
];

/** Simulated network time, so loading and sending states are visible. */
const LATENCY_MS = 600;
const settle = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), LATENCY_MS));
const never = <T,>() => new Promise<T>(() => undefined);
type Refusal = Exclude<ApiResult<never>, { kind: "ok" }>;

function failureFor(failure: Failure, call: "read" | "create"): Refusal | null {
  if (failure === "session") return { kind: "unauthenticated" };
  if (failure === "refused")
    return call === "create" ? { kind: "failed", status: 422, code: "validation_failed" } : null;
  return failure === call ? { kind: "unavailable" } : null;
}

/** An in-memory stand-in for the B-11 endpoints; a sent case is added to the sample for this visit. */
function createDevApi(id: SampleId, failure: Failure, loading: boolean): SupportApi {
  const data = sample(id, new Date());
  let items: SupportCase[] = [...data.items];
  let next = 200;
  const answer = <T,>(call: "read" | "create", value: () => T): Promise<ApiResult<T>> => {
    if (loading) return never();
    return settle(failureFor(failure, call) ?? { kind: "ok", data: value() });
  };
  return {
    cases: () => answer("read", () => ({ ...data, items, refreshedAt: new Date().toISOString() })),
    create: (body) =>
      answer("create", () => {
        next += 1;
        const now = new Date().toISOString();
        const item: SupportCase = {
          id: crypto.randomUUID(),
          reference: `SAMPLE-${next}`,
          subject: body.subject,
          topic: body.topic,
          status: "open",
          createdAt: now,
          updatedAt: now,
          messages: [
            {
              id: `m-${next}`,
              from: "partner",
              authorName: "Sample partner member",
              body: body.description,
              sentAt: now,
            },
          ],
        };
        items = [item, ...items];
        return item;
      }),
  };
}

/**
 * Development only (the Support page never renders this in a production
 * build; CI checks the build for DEV_FIXTURE_MARKER): the real account,
 * sample cases in each status, no cases yet, no permission to open a case,
 * a contact with an email only, and loading, with switches that make the
 * read or the send fail, refuse the send, or end the session. English only,
 * like the other dev previews.
 */
export function SupportDevPreview(props: SupportViewProps) {
  const [mode, setMode] = useState<Mode>("real");
  const [failure, setFailure] = useState<Failure>("none");
  const ids = { mode: useId(), failure: useId() };
  const real = mode === "real";

  const api = useMemo(() => {
    if (mode === "real") return props.api;
    return createDevApi(mode === "loading" ? "sample" : mode, failure, mode === "loading");
  }, [mode, failure, props.api]);

  return (
    <div data-dev-fixture={real ? undefined : DEV_FIXTURE_MARKER}>
      {/* keyed by mode only: switching the call outcome keeps a typed draft, so a failed then working send can be tried */}
      <SupportView key={mode} {...props} api={api} />
      <aside
        aria-label="Development preview"
        className="fixed inset-e-4 bottom-23 z-60 flex flex-wrap items-center gap-2 rounded-3xl bg-(--m-float) px-3 py-2 shadow-[var(--m-shadow-pop),inset_0_0_0_1px_var(--m-line)] lg:inset-e-5 lg:bottom-5"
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
