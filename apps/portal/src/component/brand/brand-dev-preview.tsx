"use client";

import { useId, useMemo, useState } from "react";
import { FlaskConical } from "lucide-react";
import type { BrandRequest } from "@melp/contracts/draft";
import { DEV_FIXTURE_MARKER } from "../../components/home/fixtures/actions";
import type { ApiResult } from "../../lib/api/result";
import { SelectMenu } from "../form/select-menu";
import type { BrandApi } from "./brand-api";
import { BrandView, type BrandViewProps } from "./brand-view";
import { sample, type BrandSample, type SampleId } from "./fixtures/brand";

type Mode = "real" | SampleId | "loading";
type Failure = "none" | "assets" | "requests" | "submit" | "invalid" | "download" | "session";

const MODES: readonly { id: Mode; label: string }[] = [
  { id: "real", label: "Real account" },
  { id: "sample", label: "Sample kit" },
  { id: "no_requests", label: "No requests yet" },
  { id: "lockup_limited", label: "Lockup limited" },
  { id: "finish_onboarding", label: "Finish onboarding" },
  { id: "await_approval", label: "Awaiting approval" },
  { id: "none_published", label: "None published" },
  { id: "loading", label: "Loading" },
];
const FAILURES: readonly { id: Failure; label: string }[] = [
  { id: "none", label: "Calls work" },
  { id: "assets", label: "Assets fail" },
  { id: "requests", label: "Requests fail" },
  { id: "submit", label: "Send fails" },
  { id: "invalid", label: "Send refused" },
  { id: "download", label: "Download link fails" },
  { id: "session", label: "Session ends" },
];

/** How long a sample signed link lasts; the real lifetime is set by `files`. */
const LINK_LIFETIME_MS = 5 * 60_000;
/** Simulated network time, so loading states are visible. */
const LATENCY_MS = 600;
const settle = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), LATENCY_MS));
const never = <T,>() => new Promise<T>(() => undefined);
type Call = "assets" | "requests" | "submit" | "download";
type Refusal = Exclude<ApiResult<never>, { kind: "ok" }>;

/** The failure the chosen switch puts on one call, or null when that call works. */
function failureFor(failure: Failure, call: Call): Refusal | null {
  if (failure === "session") return { kind: "unauthenticated" };
  if (failure === "invalid")
    return call === "submit" ? { kind: "failed", status: 422, code: "validation_failed" } : null;
  return failure === call ? { kind: "unavailable" } : null;
}

/** An in-memory stand-in for the B-9 endpoints; a sent request is added to the sample for this visit. */
function createDevApi(data: BrandSample, failure: Failure, loading: boolean): BrandApi {
  let items: BrandRequest[] = [...data.requests.items];
  let next = 2000;
  const answer = <T,>(call: Call, value: () => T): Promise<ApiResult<T>> => {
    if (loading) return never();
    const failed = failureFor(failure, call);
    return settle(failed ?? { kind: "ok", data: value() });
  };
  return {
    assets: () => answer("assets", () => data.assets),
    downloadLink: (assetId) =>
      answer("download", () => ({
        url: `https://files.example/${assetId}`,
        expiresAt: new Date(Date.now() + LINK_LIFETIME_MS).toISOString(),
      })),
    requests: () => answer("requests", () => ({ items, refreshedAt: new Date().toISOString() })),
    submit: (body) =>
      answer("submit", () => {
        const now = new Date().toISOString();
        const asset = data.assets.items.find((a) => a.id === body.assetId);
        next += 1;
        const created: BrandRequest = {
          id: crypto.randomUUID(),
          reference: `BR-${next}`,
          assetId: body.assetId,
          assetName: asset?.name ?? "Sample asset",
          channel: body.channel,
          description: body.description,
          publishOn: body.publishOn,
          revises: body.revises,
          status: "submitted",
          decision: { state: "waiting" },
          revocation: null,
          canRevise: false,
          history: [{ id: `h-${next}`, kind: "submitted", at: now }],
          submittedAt: now,
          updatedAt: now,
        };
        // a revision closes the request it revises for further revision
        items = [created, ...items.map((r) => (r.id === body.revises ? { ...r, canRevise: false } : r))];
        return created;
      }),
  };
}

/**
 * Development only (the Brand page never renders this in a production build;
 * CI checks the build for DEV_FIXTURE_MARKER): the real account, a sample
 * kit with requests in every status, the partnership lockup before approval,
 * each reason for having no asset, and loading, with switches that make one
 * call fail or end the session. English only, like the other dev previews.
 */
export function BrandDevPreview(props: BrandViewProps) {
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
      <BrandView key={`${mode}-${failure}`} {...props} api={api} />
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
