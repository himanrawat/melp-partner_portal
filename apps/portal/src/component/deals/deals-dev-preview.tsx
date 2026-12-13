"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { FlaskConical } from "lucide-react";
import type { DealDetail, DealListResponse } from "@melp/contracts";
import { DEV_FIXTURE_MARKER } from "../../components/home/fixtures/actions";
import type { ApiResult } from "../../lib/api/result";
import { SelectMenu } from "../form/select-menu";
import type { DealQuery, DealsApi } from "./deals-api";
import { toSummary } from "./deals-model";
import { DealsView, type DealsState, type DealsViewProps } from "./deals-view";
import { newProtection, sampleDeals, sampleList, type SampleId } from "./fixtures/deals";

type Mode = "real" | SampleId | "loading" | "error";
type Failure = "none" | "unavailable" | "denied" | "conflict";

const MODES: readonly { id: Mode; label: string }[] = [
  { id: "real", label: "Real account" },
  { id: "pipeline", label: "Deals and referrals" },
  { id: "empty", label: "No records yet" },
  { id: "referrer", label: "Referral track" },
  { id: "loading", label: "Loading" },
  { id: "error", label: "Unavailable" },
];
const FAILURES: readonly { id: Failure; label: string }[] = [
  { id: "none", label: "Requests work" },
  { id: "unavailable", label: "Requests fail" },
  { id: "denied", label: "Requests denied" },
  { id: "conflict", label: "Requests conflict" },
];

/** Simulated network time, so busy states are visible. */
const LATENCY_MS = 700;
const settle = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), LATENCY_MS));
const FAILED: Readonly<Record<Exclude<Failure, "none">, Exclude<ApiResult<never>, { kind: "ok" }>>> = {
  unavailable: { kind: "unavailable" },
  denied: { kind: "failed", status: 403, code: "forbidden" },
  conflict: { kind: "failed", status: 409, code: "conflict" },
};

type Store = { deals: DealDetail[]; list: DealListResponse | null };

function matches(deal: DealDetail, query: DealQuery): boolean {
  const inTab = query.tab === "favorites" ? deal.favorite : deal.direction === query.tab;
  const q = query.q.trim().toLocaleLowerCase();
  const text = `${deal.company} ${deal.title ?? ""}`.toLocaleLowerCase();
  return inTab && (query.status === null || deal.status === query.status) && (q === "" || text.includes(q));
}

/** An in-memory stand-in for the B-4 endpoints. */
function createDevApi() {
  const store: Store = { deals: [], list: null };
  let failure: Failure = "none";
  let created = 0;
  const stamp = () => new Date().toISOString();
  const change = (id: string, edit: (deal: DealDetail) => DealDetail): Promise<ApiResult<DealDetail>> => {
    if (failure !== "none") return settle(FAILED[failure]);
    const deal = store.deals.find((d) => d.id === id);
    if (deal === undefined) return settle({ kind: "failed", status: 404, code: "not_found" });
    const next = { ...edit(deal), updatedAt: stamp(), refreshedAt: stamp() };
    store.deals = store.deals.map((d) => (d.id === id ? next : d));
    return settle({ kind: "ok", data: next });
  };
  const api: DealsApi = {
    list: (query) => {
      if (failure !== "none") return settle(FAILED[failure]);
      if (store.list === null) return settle(FAILED.unavailable);
      const items = store.deals.filter((d) => matches(d, query)).map(toSummary);
      const counts = {
        outbound: store.deals.filter((d) => d.direction === "outbound").length,
        inbound: store.deals.filter((d) => d.direction === "inbound").length,
        favorites: store.deals.filter((d) => d.favorite).length,
      };
      return settle({ kind: "ok", data: { ...store.list, items, counts, total: items.length, refreshedAt: stamp() } });
    },
    get: (id) => {
      if (failure !== "none") return settle(FAILED[failure]);
      const deal = store.deals.find((d) => d.id === id);
      return settle(
        deal === undefined ? { kind: "failed", status: 404, code: "not_found" } : { kind: "ok", data: deal },
      );
    },
    register: (request) => {
      if (failure !== "none") return settle(FAILED[failure]);
      created += 1;
      const at = stamp();
      const common = {
        id: `5e2c7a90-1b3d-4f5e-8a6c-${String(500 + created).padStart(12, "0")}`,
        direction: "outbound" as const,
        favorite: false,
        company: request.customer.company,
        status: "submitted" as const,
        protectionEndsAt: null,
        owner: "You",
        updatedAt: at,
        customer: request.customer,
        contact: request.contact,
        notes: request.notes,
        submittedBy: "You",
        submission: { state: "received" as const, at },
        review: { state: "waiting" as const, dueBy: null, decidedAt: null, reason: null, note: null },
        actions: { extend: false, createWorkspace: false, addInfo: false },
        activity: [],
        refreshedAt: at,
      };
      const deal: DealDetail =
        request.kind === "deal"
          ? {
              ...common,
              kind: "deal",
              title: request.opportunity.title,
              opportunity: request.opportunity,
              protection: newProtection(),
              workspace: { state: "not_available", url: null },
            }
          : { ...common, kind: "referral", title: null };
      store.deals = [deal, ...store.deals];
      return settle({ kind: "ok", data: deal });
    },
    addInfo: (id, request) => {
      created += 1;
      const added = {
        id: `5e2c7a90-1b3d-4f5e-8a6c-${String(900 + created).padStart(12, "0")}`,
        at: stamp(),
        actor: { kind: "partner" as const, name: "You" },
        event: "info_added" as const,
        note: request.note,
      };
      return change(id, (d) => ({
        ...d,
        status: "in_review",
        actions: { ...d.actions, addInfo: false },
        submission: { state: "received", at: d.submission.at },
        activity: [added, ...d.activity],
      }));
    },
    requestExtension: (id) =>
      change(id, (d) =>
        d.kind !== "deal" || d.protection.extension === null
          ? d
          : {
              ...d,
              actions: { ...d.actions, extend: false },
              protection: { ...d.protection, extension: { ...d.protection.extension, state: "requested" } },
            },
      ),
    createWorkspace: (id) =>
      change(id, (d) =>
        d.kind !== "deal"
          ? d
          : {
              ...d,
              actions: { ...d.actions, createWorkspace: false },
              workspace: { state: "ready", url: `https://workspace.example/${d.id.slice(-4)}` },
            },
      ),
    setFavorite: (id, favorite) => change(id, (d) => ({ ...d, favorite })),
  };
  return {
    api,
    sync: (deals: readonly DealDetail[], list: DealListResponse | null) => {
      store.deals = [...deals];
      store.list = list;
    },
    setFailure: (next: Failure) => {
      failure = next;
    },
  };
}

/**
 * Development only (the Deals page never renders this in a production build;
 * CI checks the build for DEV_FIXTURE_MARKER): the real account, a fictional
 * pipeline, a connected account with no records, a referral-track account,
 * loading and unavailable, and a switch that makes every request fail, be
 * denied or conflict. English only, like the other dev previews.
 */
export function DealsDevPreview(props: DealsViewProps) {
  const [mode, setMode] = useState<Mode>("real");
  const [failure, setFailure] = useState<Failure>("none");
  const [dev] = useState(createDevApi);
  const ids = { mode: useId(), failure: useId() };

  const { state, deals } = useMemo((): Readonly<{ state: DealsState; deals: readonly DealDetail[] }> => {
    const now = new Date();
    switch (mode) {
      case "real":
        return { state: props.state, deals: [] };
      case "loading":
        return { state: { status: "loading" }, deals: [] };
      case "error":
        return {
          state: { status: "error", lastRefreshedAt: new Date(now.getTime() - 3_600_000).toISOString() },
          deals: [],
        };
      default: {
        const all = mode === "pipeline" ? sampleDeals(now, "Alex Morgan") : [];
        return { state: { status: "ready", data: sampleList(mode, all, now) }, deals: all };
      }
    }
  }, [mode, props.state]);
  useEffect(() => dev.sync(deals, state.status === "ready" ? state.data : null), [dev, deals, state]);
  useEffect(() => dev.setFailure(failure), [dev, failure]);
  const real = mode === "real";

  return (
    <div data-dev-fixture={real ? undefined : DEV_FIXTURE_MARKER}>
      <DealsView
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
          Request outcome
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
