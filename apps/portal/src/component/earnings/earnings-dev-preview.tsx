"use client";

import { useId, useMemo, useState } from "react";
import { FlaskConical } from "lucide-react";
import { DEV_FIXTURE_MARKER } from "../../components/home/fixtures/actions";
import type { ApiResult } from "../../lib/api/result";
import { SelectMenu } from "../form/select-menu";
import type { EarningsApi } from "./earnings-api";
import { EarningsView, type EarningsViewProps } from "./earnings-view";
import { sample, type EarningsSample, type SampleId } from "./fixtures/earnings";

type Mode = "real" | SampleId | "loading";
type Failure = "none" | "all" | "totals" | "ledger" | "more" | "denied" | "session";

const MODES: readonly { id: Mode; label: string }[] = [
  { id: "real", label: "Real account" },
  { id: "sample", label: "Sample earnings" },
  { id: "multi_currency", label: "Two currencies" },
  { id: "nothing_yet", label: "Nothing accrued yet" },
  { id: "unreconciled", label: "Reconciliation failed" },
  { id: "loading", label: "Loading" },
];
const FAILURES: readonly { id: Failure; label: string }[] = [
  { id: "none", label: "Reads work" },
  { id: "all", label: "Every read fails" },
  { id: "totals", label: "Totals fail" },
  { id: "ledger", label: "Ledger fails" },
  { id: "more", label: "More rows fail" },
  { id: "denied", label: "Payouts denied" },
  { id: "session", label: "Session ends" },
];

/** Simulated network time, so loading states are visible. */
const LATENCY_MS = 600;
/** A short ledger page, so Show more appears with the sample rows. */
const PAGE_SIZE = 5;
const settle = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), LATENCY_MS));
const never = <T,>() => new Promise<T>(() => undefined);
const UNAVAILABLE = { kind: "unavailable" } as const;
const DENIED = { kind: "failed", status: 403, code: "forbidden" } as const;
const SESSION = { kind: "unauthenticated" } as const;

type Section = "totals" | "ledger" | "more" | "payouts" | "terms";

/** The failure the chosen switch puts on one read, or null when that read works. */
function failureFor(failure: Failure, section: Section): Exclude<ApiResult<never>, { kind: "ok" }> | null {
  switch (failure) {
    case "all":
      return UNAVAILABLE;
    case "session":
      return section === "ledger" ? SESSION : null;
    case "denied":
      return section === "payouts" ? DENIED : null;
    case "none":
      return null;
    default:
      return failure === section ? UNAVAILABLE : null;
  }
}

/** An in-memory stand-in for the B-7 endpoints, paging the ledger by an index cursor. */
function createDevApi(data: EarningsSample, failure: Failure, loading: boolean): EarningsApi {
  const answer = <T,>(section: Section, value: T): Promise<ApiResult<T>> => {
    if (loading) return never();
    const failed = failureFor(failure, section);
    return settle(failed ?? { kind: "ok", data: value });
  };
  return {
    totals: () => answer("totals", { ...data.totals, refreshedAt: new Date().toISOString() }),
    payouts: () => answer("payouts", { ...data.payouts, refreshedAt: new Date().toISOString() }),
    terms: () => answer("terms", data.terms),
    ledger: ({ status, cursor }) => {
      const matching = data.ledger.filter((e) => status === null || e.status === status);
      const start = cursor === null ? 0 : Number(cursor);
      const end = start + PAGE_SIZE;
      const page = {
        items: matching.slice(start, end),
        nextCursor: end < matching.length ? String(end) : null,
        refreshedAt: new Date().toISOString(),
      };
      return answer(cursor === null ? "ledger" : "more", page);
    },
  };
}

/**
 * Development only (the Earnings page never renders this in a production
 * build; CI checks the build for DEV_FIXTURE_MARKER): the real account,
 * fictional earnings, two currencies, nothing accrued yet, a failed
 * reconciliation and loading, with switches that make one read or all of
 * them fail, deny one, or end the session. English only, like the other dev previews.
 */
export function EarningsDevPreview(props: EarningsViewProps) {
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
      <EarningsView key={`${mode}-${failure}`} {...props} api={api} />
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
          Read outcome
        </label>
        <SelectMenu
          id={ids.failure}
          size="sm"
          className="w-44"
          disabled={real}
          options={FAILURES.map((f) => ({ value: f.id, label: f.label }))}
          value={failure}
          onChange={setFailure}
        />
      </aside>
    </div>
  );
}
