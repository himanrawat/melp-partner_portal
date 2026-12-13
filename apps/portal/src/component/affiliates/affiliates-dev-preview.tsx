"use client";

import { useId, useMemo, useState } from "react";
import { FlaskConical } from "lucide-react";
import type { AffiliateLink } from "@melp/contracts/draft";
import { DEV_FIXTURE_MARKER } from "../../components/home/fixtures/actions";
import type { ApiResult } from "../../lib/api/result";
import { SelectMenu } from "../form/select-menu";
import type { AffiliatesApi } from "./affiliates-api";
import { AffiliatesView, type AffiliatesViewProps } from "./affiliates-view";
import { sample, type SampleId } from "./fixtures/affiliates";

type Mode = "real" | SampleId | "loading";
type Failure = "none" | "read" | "create" | "refused" | "copy" | "session";

const MODES: readonly { id: Mode; label: string }[] = [
  { id: "real", label: "Real account" },
  { id: "sample", label: "Sample links" },
  { id: "no_links", label: "No links yet" },
  { id: "no_policy", label: "No attribution policy" },
  { id: "cannot_create", label: "Cannot create" },
  { id: "finish_onboarding", label: "Finish onboarding" },
  { id: "await_approval", label: "Awaiting approval" },
  { id: "track_not_eligible", label: "Track not eligible" },
  { id: "loading", label: "Loading" },
];
const FAILURES: readonly { id: Failure; label: string }[] = [
  { id: "none", label: "Calls work" },
  { id: "read", label: "Links fail" },
  { id: "create", label: "Create fails" },
  { id: "refused", label: "Create refused" },
  { id: "copy", label: "Copy refused" },
  { id: "session", label: "Session ends" },
];

/** Simulated network time, so loading states are visible. */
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

/** An in-memory stand-in for the B-10 endpoints; a created link is added to the sample for this visit. */
function createDevApi(id: SampleId, failure: Failure, loading: boolean): AffiliatesApi {
  const data = sample(id, new Date());
  let items: AffiliateLink[] = [...data.items];
  let next = 100;
  const answer = <T,>(call: "read" | "create", value: () => T): Promise<ApiResult<T>> => {
    if (loading) return never();
    return settle(failureFor(failure, call) ?? { kind: "ok", data: value() });
  };
  return {
    links: () => answer("read", () => ({ ...data, items, refreshedAt: new Date().toISOString() })),
    create: (body) =>
      answer("create", () => {
        next += 1;
        const destination = data.destinations.find((d) => d.id === body.destinationId) ?? {
          id: body.destinationId,
          label: body.destinationId,
        };
        const link: AffiliateLink = {
          id: crypto.randomUUID(),
          name: body.name,
          destination,
          url: `https://go.example/s-${next}`,
          status: "active",
          performance: { state: "pending" },
          createdAt: new Date().toISOString(),
        };
        items = [link, ...items];
        return link;
      }),
  };
}

const refuseCopy = () => Promise.resolve(false);

/**
 * Development only (the Affiliate links page never renders this in a
 * production build; CI checks the build for DEV_FIXTURE_MARKER): the real
 * account, sample links with pending, ready and failed figures and a paused
 * link, no links yet, no attribution policy, no permission to create, each
 * reason for not being eligible, and loading, with switches that make the
 * read or creation fail, refuse the copy, or end the session. English only,
 * like the other dev previews.
 */
export function AffiliatesDevPreview(props: AffiliatesViewProps) {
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
      <AffiliatesView
        key={`${mode}-${failure}`}
        {...props}
        api={api}
        copy={failure === "copy" ? refuseCopy : props.copy}
      />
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
