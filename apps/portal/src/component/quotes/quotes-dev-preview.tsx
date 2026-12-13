"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { FlaskConical } from "lucide-react";
import type { QuoteDetail, QuoteListResponse } from "@melp/contracts/draft";
import { DEV_FIXTURE_MARKER } from "../../components/home/fixtures/actions";
import type { ApiResult } from "../../lib/api/result";
import { SelectMenu } from "../form/select-menu";
import type { QuotesApi } from "./quotes-api";
import { QuotesView, type QuotesState, type QuotesViewProps } from "./quotes-view";
import { newQuote, sampleList, sampleQuotes, toSummary, type SampleId } from "./fixtures/quotes";

type Mode = "real" | SampleId | "loading" | "error";
type Failure = "none" | "reads" | "unavailable" | "denied" | "conflict" | "session";

const MODES: readonly { id: Mode; label: string }[] = [
  { id: "real", label: "Real account" },
  { id: "pilot", label: "Pilot quotes" },
  { id: "none", label: "Pilot, no quotes" },
  { id: "role", label: "May not request" },
  { id: "not_pilot", label: "Not in the pilot" },
  { id: "loading", label: "Loading" },
  { id: "error", label: "Unavailable" },
];
const FAILURES: readonly { id: Failure; label: string }[] = [
  { id: "none", label: "Calls work" },
  { id: "reads", label: "Reads fail" },
  { id: "unavailable", label: "Changes fail" },
  { id: "denied", label: "Changes denied" },
  { id: "conflict", label: "Changes conflict" },
  { id: "session", label: "Signed out (all calls)" },
];

/** Simulated network time, so loading and sending states are visible. */
const LATENCY_MS = 600;
const settle = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), LATENCY_MS));
const FAILED: Readonly<Record<Exclude<Failure, "none" | "reads">, Exclude<ApiResult<never>, { kind: "ok" }>>> = {
  unavailable: { kind: "unavailable" },
  denied: { kind: "failed", status: 403, code: "forbidden" },
  conflict: { kind: "failed", status: 409, code: "conflict" },
  session: { kind: "unauthenticated" },
};

/** An in-memory stand-in for the B-6 endpoints. */
function createDevApi() {
  let quotes: QuoteDetail[] = [];
  let list: QuoteListResponse | null = null;
  let failure: Failure = "none";
  let created = 0;
  const readFailed = () => failure === "reads" || list === null;
  const writeFailed = () => (failure === "none" || failure === "reads" ? null : FAILED[failure]);
  const update = (
    id: string,
    change: (q: QuoteDetail, now: string) => QuoteDetail,
  ): Promise<ApiResult<QuoteDetail>> => {
    const failed = writeFailed();
    if (failed) return settle(failed);
    const found = quotes.find((q) => q.id === id);
    if (found === undefined) return settle({ kind: "failed", status: 404, code: "not_found" });
    const next = change(found, new Date().toISOString());
    quotes = quotes.map((q) => (q.id === id ? next : q));
    return settle({ kind: "ok", data: next });
  };
  const api: QuotesApi = {
    list: ({ status, q }) => {
      if (failure === "session") return settle(FAILED.session);
      if (readFailed() || list === null) return settle({ kind: "unavailable" });
      const needle = q.trim().toLocaleLowerCase();
      const items = list.access.granted
        ? quotes
            .filter(
              (x) =>
                (status === null || x.status === status) &&
                (needle === "" || `${x.customer} ${x.reference}`.toLocaleLowerCase().includes(needle)),
            )
            .map(toSummary)
        : [];
      return settle({
        kind: "ok",
        data: { ...list, items, total: items.length, refreshedAt: new Date().toISOString() },
      });
    },
    get: (id) => {
      if (failure === "session") return settle(FAILED.session);
      if (readFailed()) return settle({ kind: "unavailable" });
      const found = quotes.find((x) => x.id === id);
      return settle(
        found === undefined ? { kind: "failed", status: 404, code: "not_found" } : { kind: "ok", data: found },
      );
    },
    request: (body) => {
      const failed = writeFailed();
      if (failed) return settle(failed);
      created += 1;
      const quote = newQuote(created, body, new Date());
      quotes = [quote, ...quotes];
      return settle({ kind: "ok", data: quote });
    },
    reply: (id, { note }) =>
      update(id, (q, now) => ({
        ...q,
        status: "in_review",
        updatedAt: now,
        decision: { state: "waiting", dueBy: null },
        actions: { ...q.actions, reply: false },
        activity: [
          ...q.activity,
          { id: crypto.randomUUID(), at: now, actor: "partner", who: "Alex Morgan", text: note },
        ],
      })),
    withdraw: (id) =>
      update(id, (q, now) => ({
        ...q,
        status: "withdrawn",
        updatedAt: now,
        actions: { reply: false, withdraw: false, retryDocument: false },
      })),
    retryDocument: (id) =>
      update(id, (q, now) => ({
        ...q,
        updatedAt: now,
        document: { state: "generating", since: now },
        actions: { ...q.actions, retryDocument: false },
      })),
  };
  return {
    api,
    sync: (nextQuotes: readonly QuoteDetail[], nextList: QuoteListResponse | null) => {
      quotes = [...nextQuotes];
      list = nextList;
    },
    setFailure: (next: Failure) => {
      failure = next;
    },
  };
}

/**
 * Development only (the Quotes page never renders this in a production
 * build; CI checks the build for DEV_FIXTURE_MARKER): the real account,
 * fictional pilot quotes in every decision, document and order state, a pilot
 * with no quotes, a person who may not request, an account outside the pilot,
 * loading and unavailable, and a switch that makes reads fail or changes fail,
 * be denied or conflict. English only, like the other dev previews.
 */
export function QuotesDevPreview(props: QuotesViewProps) {
  const [mode, setMode] = useState<Mode>("real");
  const [failure, setFailure] = useState<Failure>("none");
  const [dev] = useState(createDevApi);
  const ids = { mode: useId(), failure: useId() };

  const { state, quotes } = useMemo((): Readonly<{ state: QuotesState; quotes: readonly QuoteDetail[] }> => {
    const now = new Date();
    switch (mode) {
      case "real":
        return { state: props.state, quotes: [] };
      case "loading":
        return { state: { status: "loading" }, quotes: [] };
      case "error":
        return {
          state: { status: "error", lastRefreshedAt: new Date(now.getTime() - 3_600_000).toISOString() },
          quotes: [],
        };
      default: {
        const all = mode === "pilot" || mode === "role" ? sampleQuotes(now) : [];
        return { state: { status: "ready", data: sampleList(mode, all, now) }, quotes: all };
      }
    }
  }, [mode, props.state]);
  useEffect(() => dev.sync(quotes, state.status === "ready" ? state.data : null), [dev, quotes, state]);
  useEffect(() => dev.setFailure(failure), [dev, failure]);
  const real = mode === "real";

  return (
    <div data-dev-fixture={real ? undefined : DEV_FIXTURE_MARKER}>
      <QuotesView
        key={mode}
        {...props}
        state={state}
        api={real ? props.api : dev.api}
        onRetry={mode === "error" ? () => setMode("loading") : props.onRetry}
      />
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
