"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { FlaskConical } from "lucide-react";
import type { CustomerDetail, CustomerListResponse } from "@melp/contracts/draft";
import { DEV_FIXTURE_MARKER } from "../../components/home/fixtures/actions";
import type { ApiResult } from "../../lib/api/result";
import { SelectMenu } from "../form/select-menu";
import type { CustomersApi } from "./customers-api";
import { CustomersView, type CustomersState, type CustomersViewProps } from "./customers-view";
import { sampleCustomers, sampleList, type SampleId } from "./fixtures/customers";

type Mode = "real" | SampleId | "loading" | "error";
type Failure = "none" | "unavailable" | "denied";

const MODES: readonly { id: Mode; label: string }[] = [
  { id: "real", label: "Real account" },
  { id: "pilot", label: "Pilot customers" },
  { id: "none", label: "Pilot, none assigned" },
  { id: "not_pilot", label: "Not in the pilot" },
  { id: "affiliate", label: "Affiliate track" },
  { id: "loading", label: "Loading" },
  { id: "error", label: "Unavailable" },
];
const FAILURES: readonly { id: Failure; label: string }[] = [
  { id: "none", label: "Reads work" },
  { id: "unavailable", label: "Reads fail" },
  { id: "denied", label: "Reads denied" },
];

/** Simulated network time, so loading states are visible. */
const LATENCY_MS = 600;
const settle = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), LATENCY_MS));
const FAILED: Readonly<Record<Exclude<Failure, "none">, Exclude<ApiResult<never>, { kind: "ok" }>>> = {
  unavailable: { kind: "unavailable" },
  denied: { kind: "failed", status: 403, code: "forbidden" },
};

/** An in-memory stand-in for the B-5 endpoints. */
function createDevApi() {
  let customers: readonly CustomerDetail[] = [];
  let list: CustomerListResponse | null = null;
  let failure: Failure = "none";
  const api: CustomersApi = {
    list: ({ status, q }) => {
      if (failure !== "none") return settle(FAILED[failure]);
      if (list === null) return settle(FAILED.unavailable);
      const needle = q.trim().toLocaleLowerCase();
      const items = list.items.filter(
        (c) =>
          (status === null || c.status === status) && (needle === "" || c.name.toLocaleLowerCase().includes(needle)),
      );
      return settle({
        kind: "ok",
        data: { ...list, items, total: items.length, refreshedAt: new Date().toISOString() },
      });
    },
    get: (id) => {
      if (failure !== "none") return settle(FAILED[failure]);
      const customer = customers.find((c) => c.id === id);
      return settle(
        customer === undefined ? { kind: "failed", status: 404, code: "not_found" } : { kind: "ok", data: customer },
      );
    },
  };
  return {
    api,
    sync: (nextCustomers: readonly CustomerDetail[], nextList: CustomerListResponse | null) => {
      customers = nextCustomers;
      list = nextList;
    },
    setFailure: (next: Failure) => {
      failure = next;
    },
  };
}

/**
 * Development only (the Customers page never renders this in a production
 * build; CI checks the build for DEV_FIXTURE_MARKER): the real account,
 * fictional pilot customers, a pilot with none assigned, accounts outside the
 * pilot, loading and unavailable, and a switch that makes reads fail or be
 * denied. English only, like the other dev previews.
 */
export function CustomersDevPreview(props: CustomersViewProps) {
  const [mode, setMode] = useState<Mode>("real");
  const [failure, setFailure] = useState<Failure>("none");
  const [dev] = useState(createDevApi);
  const ids = { mode: useId(), failure: useId() };

  const { state, customers } = useMemo((): Readonly<{
    state: CustomersState;
    customers: readonly CustomerDetail[];
  }> => {
    const now = new Date();
    switch (mode) {
      case "real":
        return { state: props.state, customers: [] };
      case "loading":
        return { state: { status: "loading" }, customers: [] };
      case "error":
        return {
          state: { status: "error", lastRefreshedAt: new Date(now.getTime() - 3_600_000).toISOString() },
          customers: [],
        };
      default: {
        const all = mode === "pilot" ? sampleCustomers(now) : [];
        return { state: { status: "ready", data: sampleList(mode, all, now) }, customers: all };
      }
    }
  }, [mode, props.state]);
  useEffect(() => dev.sync(customers, state.status === "ready" ? state.data : null), [dev, customers, state]);
  useEffect(() => dev.setFailure(failure), [dev, failure]);
  const real = mode === "real";

  return (
    <div data-dev-fixture={real ? undefined : DEV_FIXTURE_MARKER}>
      <CustomersView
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
          Read outcome
        </label>
        <SelectMenu
          id={ids.failure}
          size="sm"
          className="w-40"
          disabled={real}
          options={FAILURES.map((f) => ({ value: f.id, label: f.label }))}
          value={failure}
          onChange={setFailure}
        />
      </aside>
    </div>
  );
}
