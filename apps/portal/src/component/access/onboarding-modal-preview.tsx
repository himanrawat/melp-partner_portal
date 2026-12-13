"use client";

import { useEffect, useMemo, useState } from "react";
import { FlaskConical } from "lucide-react";
import type { OnboardingResponse } from "@melp/contracts";
import { DEV_FIXTURE_MARKER } from "../../components/home/fixtures/actions";
import type { ApiResult } from "../../lib/api/result";
import { SAMPLE_PERSON as PERSON, sampleOnboarding, type SampleId } from "../onboarding/fixtures/onboarding";
import type { OnboardingApi } from "../onboarding/onboarding-api";
import { OnboardingModal } from "./onboarding-modal";
import type { PreviewSample } from "./onboarding-preview-samples";

/** Simulated network time, so busy states are visible. */
const LATENCY_MS = 600;
const settle = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), LATENCY_MS));

const SAMPLES: readonly { id: PreviewSample; label: string; record: SampleId }[] = [
  { id: "blank", label: "New sign-up", record: "new" },
  { id: "started", label: "Half filled", record: "apply" },
  { id: "agreement", label: "Approved", record: "agreement" },
  { id: "payout", label: "Payout", record: "payout" },
];

/**
 * An in-memory stand-in for the onboarding endpoints; `setFailing` makes
 * every change fail. Submitting approves at once, as for a partner Melp
 * created, so the steps after approval can be seen in one go.
 */
function createPreviewApi() {
  let current: OnboardingResponse | null = null;
  let failing = false;
  const respond = (next: (d: OnboardingResponse) => OnboardingResponse): Promise<ApiResult<OnboardingResponse>> => {
    if (failing || current === null) return settle({ kind: "unavailable" });
    current = { ...next(current), refreshedAt: now() };
    return settle({ kind: "ok", data: current });
  };
  const now = () => new Date().toISOString();
  const api: OnboardingApi = {
    saveDraft: (draft) => respond((d) => ({ ...d, application: { status: "draft", draft, savedAt: now() } })),
    submitApplication: (answers) =>
      respond((d) => ({
        ...d,
        application: {
          status: "approved",
          track: answers.partnership.track,
          answers,
          decidedAt: now(),
          reviewer: null,
        },
        agreement: { status: "ready", version: "2026.2 (sample)", documentUrl: null },
      })),
    acceptAgreement: (a) =>
      respond((d) => ({
        ...d,
        agreement: {
          status: "accepted",
          version: a.version,
          legalName: a.legalName,
          address: a.address,
          city: a.city,
          postalCode: a.postalCode,
          signerName: a.signerName,
          signerTitle: a.signerTitle,
          documentUrl: null,
          acceptedAt: now(),
        },
        payout: { status: "not_started" },
      })),
    sendPayout: (details) =>
      respond((d) => ({
        ...d,
        payout: {
          status: "in_review",
          holder: details.holder,
          account: `•••• ${details.account.slice(-4)}`,
          taxId: `•••• ${details.taxId.slice(-4)}`,
          bankCode: details.bankCode,
          submittedAt: now(),
        },
      })),
    deferPayout: () => respond((d) => ({ ...d, payout: { status: "deferred" } })),
  };
  return {
    api,
    reset: (record: OnboardingResponse) => {
      current = record;
    },
    setFailing: (on: boolean) => {
      failing = on;
    },
  };
}

/**
 * Development only (the route answers 404 in production and never imports
 * this file there): the onboarding modal with fictional data and an
 * in-memory API, so every step can be seen without signing up. English
 * only, like the other dev previews.
 */
export function OnboardingModalPreview({ initial }: Readonly<{ initial: PreviewSample }>) {
  const [id, setId] = useState<PreviewSample>(initial);
  const [run, setRun] = useState(0);
  const [failing, setFailing] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [dev] = useState(createPreviewApi);
  const key = `${id}-${run}`;
  const record = SAMPLES.find((s) => s.id === id)?.record ?? "new";
  // a fresh record for each run, so "restart" starts over
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` restarts the preview on purpose
  const data = useMemo(() => sampleOnboarding(record, new Date()), [record, run]);
  useEffect(() => dev.reset(data), [dev, data]);
  useEffect(() => dev.setFailing(failing), [dev, failing]);

  const restart = (message: string) => {
    setNote(message);
    setRun((n) => n + 1);
  };

  return (
    <div data-dev-fixture={DEV_FIXTURE_MARKER} className="contents">
      <OnboardingModal
        key={key}
        name={PERSON.name}
        email={PERSON.email}
        onboarding={data}
        api={dev.api}
        onLeave={async () => restart("Signed out (preview). In the portal this goes to the sign-in page.")}
        onDone={() => restart("Done (preview). In the portal the waiting screen or the workspace opens next.")}
      />
      <aside
        aria-label="Development preview"
        className="fixed inset-e-4 bottom-4 z-80 grid max-w-sm gap-2 rounded-3xl bg-(--m-float) px-4 py-3 text-[12.5px] shadow-(--m-shadow-pop)"
      >
        <div className="flex flex-wrap items-center gap-2">
          <FlaskConical size={15} strokeWidth={1.6} className="m-faint" aria-hidden="true" />
          {SAMPLES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={s.id === id}
              className={s.id === id ? "m-btn m-btn-ink h-8 px-3" : "m-btn h-8 px-3"}
              onClick={() => {
                setId(s.id);
                restart("");
              }}
            >
              {s.label}
            </button>
          ))}
          <label className="flex items-center gap-1.5 font-semibold">
            <input type="checkbox" checked={failing} onChange={(e) => setFailing(e.target.checked)} />
            Saves fail
          </label>
        </div>
        <p role="status" className="m-faint">
          {note}
        </p>
      </aside>
    </div>
  );
}
