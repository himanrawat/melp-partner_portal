"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { FlaskConical } from "lucide-react";
import type { OnboardingResponse } from "@melp/contracts/draft";
import { DEV_FIXTURE_MARKER } from "../../components/home/fixtures/actions";
import type { ApiResult } from "../../lib/api/result";
import { SelectMenu } from "../form/select-menu";
import { sampleOnboarding, type SampleId } from "./fixtures/onboarding";
import type { OnboardingApi } from "./onboarding-api";
import { OnboardingView, type OnboardingState, type OnboardingViewProps } from "./onboarding-view";

type Mode = "real" | SampleId | "loading" | "error";
const MODES: readonly { id: Mode; label: string }[] = [
  { id: "real", label: "Real account" },
  { id: "new", label: "Just joined" },
  { id: "apply", label: "Application in progress" },
  { id: "changes", label: "Changes requested" },
  { id: "review", label: "Waiting for approval" },
  { id: "rejected", label: "Not approved" },
  { id: "sign", label: "Agreement to sign" },
  { id: "sent", label: "Signature pending" },
  { id: "verify", label: "Tax and bank details" },
  { id: "training", label: "Training assigned" },
  { id: "done", label: "Complete" },
  { id: "loading", label: "Loading" },
  { id: "error", label: "Unavailable" },
];

/** Simulated network time, so busy states are visible. */
const LATENCY_MS = 700;
const settle = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), LATENCY_MS));

/** "•••• " plus at most the last four letters or digits, as the API would return. */
const mask = (value: string) => `•••• ${value.replaceAll(/[^0-9A-Za-z]/g, "").slice(-4)}`;

/**
 * An in-memory stand-in for the B-2 endpoints. `sync` records the record on
 * screen; `failing` makes every change fail.
 */
function createDevApi() {
  let current: OnboardingResponse | null = null;
  let failing = false;
  const now = () => new Date().toISOString();
  const respond = (next: (d: OnboardingResponse) => OnboardingResponse): Promise<ApiResult<OnboardingResponse>> => {
    if (failing || current === null) return settle({ kind: "unavailable" });
    return settle({ kind: "ok", data: { ...next(current), refreshedAt: now() } });
  };
  const api: OnboardingApi = {
    saveDraft: (draft) => respond((d) => ({
      ...d,
      application: d.application.status === "changes_requested" ? { ...d.application, draft } : { status: "draft", draft, savedAt: now() },
    })),
    submitApplication: (a) => respond((d) => ({
      ...d,
      application: { status: "submitted", track: a.partnership.track, submittedAt: now(), reviewer: null, expectedBy: null },
    })),
    startSigning: () => settle(failing ? { kind: "unavailable" } : { kind: "ok", data: { url: "https://sign.example/session" } }),
    submitTax: (tax) => respond((d) => ({ ...d, tax: { status: "in_review", form: tax.form, masked: mask(tax.taxId), submittedAt: now() } })),
    submitBank: (bank) => respond((d) => ({ ...d, bank: { status: "in_review", holder: bank.holder, masked: mask(bank.account), submittedAt: now() } })),
  };
  return {
    api,
    sync: (data: OnboardingResponse | null) => { current = data; },
    setFailing: (on: boolean) => { failing = on; },
  };
}

/**
 * Development only (the onboarding page never renders this in a production
 * build; CI checks the build for DEV_FIXTURE_MARKER): switches between the
 * real account, each onboarding state with fictional sample records (typed
 * by the draft contract), and loading and unavailable states. "Changes fail"
 * makes every save, signature and verification fail, to check that progress
 * is kept. English only, like the other dev previews.
 */
export function OnboardingDevPreview(props: OnboardingViewProps) {
  const [mode, setMode] = useState<Mode>("real");
  const [failing, setFailing] = useState(false);
  const [dev] = useState(createDevApi);
  const ids = { mode: useId(), fail: useId() };

  const state: OnboardingState = useMemo(() => {
    const now = new Date();
    switch (mode) {
      case "real":
        return props.state;
      case "loading":
        return { status: "loading" };
      case "error":
        return { status: "error", lastRefreshedAt: new Date(now.getTime() - 3_600_000).toISOString() };
      default:
        return { status: "ready", data: sampleOnboarding(mode, now) };
    }
  }, [mode, props.state]);
  useEffect(() => dev.sync(state.status === "ready" ? state.data : null), [dev, state]);
  useEffect(() => dev.setFailing(failing), [dev, failing]);
  const real = mode === "real";

  return (
    <div data-dev-fixture={real ? undefined : DEV_FIXTURE_MARKER}>
      <OnboardingView
        key={mode}
        {...props}
        state={state}
        api={real ? props.api : dev.api}
        openSigning={real ? props.openSigning : () => setMode("sent")}
        onChange={dev.sync}
        onRetry={mode === "error" ? () => setMode("loading") : props.onRetry}
      />
      <aside
        aria-label="Development preview"
        className="fixed bottom-23 inset-e-4 z-80 flex flex-wrap items-center gap-2 rounded-3xl bg-(--m-float) px-3 py-2 shadow-[var(--m-shadow-pop),inset_0_0_0_1px_var(--m-line)] lg:bottom-5 lg:inset-e-5"
      >
        <FlaskConical size={15} strokeWidth={1.6} className="m-faint" aria-hidden="true" />
        <label htmlFor={ids.mode} className="m-faint text-[11px] font-bold uppercase tracking-[0.12em]">Dev state</label>
        <SelectMenu id={ids.mode} size="sm" className="w-52" options={MODES.map((m) => ({ value: m.id, label: m.label }))} value={mode} onChange={setMode} />
        <label htmlFor={ids.fail} className="flex items-center gap-1.5 text-[12.5px] font-semibold">
          <input id={ids.fail} type="checkbox" checked={failing} onChange={(e) => setFailing(e.target.checked)} disabled={real} />
          Changes fail
        </label>
      </aside>
    </div>
  );
}
