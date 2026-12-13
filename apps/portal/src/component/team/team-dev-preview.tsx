"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { FlaskConical } from "lucide-react";
import type { TeamResponse } from "@melp/contracts";
import { DEV_FIXTURE_MARKER } from "../../components/home/fixtures/actions";
import type { ApiResult } from "../../lib/api/result";
import { SelectMenu } from "../form/select-menu";
import { sampleTeam, type SampleId } from "./fixtures/team";
import type { TeamApi } from "./team-api";
import { withRole, withoutRequest } from "./team-model";
import { TeamView, type TeamState, type TeamViewProps } from "./team-view";

type Mode = "real" | SampleId | "loading" | "error" | "noAccess";
type Failure = "none" | "unavailable" | "denied" | "conflict";

const MODES: readonly { id: Mode; label: string }[] = [
  { id: "real", label: "Real account" },
  { id: "team", label: "Team with a join request" },
  { id: "closed", label: "Members not allowed" },
  { id: "alone", label: "Only you" },
  { id: "loading", label: "Loading" },
  { id: "error", label: "Unavailable" },
  { id: "noAccess", label: "No access (basic role)" },
];
const FAILURES: readonly { id: Failure; label: string }[] = [
  { id: "none", label: "Changes save" },
  { id: "unavailable", label: "Changes fail" },
  { id: "denied", label: "Changes denied" },
  { id: "conflict", label: "Changes conflict" },
];

/** Simulated network time, so saving states are visible. */
const LATENCY_MS = 700;
const settle = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), LATENCY_MS));

const FAILED: Readonly<Record<Exclude<Failure, "none">, Exclude<ApiResult<never>, { kind: "ok" }>>> = {
  unavailable: { kind: "unavailable" },
  denied: { kind: "failed", status: 403, code: "forbidden" },
  conflict: { kind: "failed", status: 409, code: "conflict" },
};

/** A fictional temporary password: shown as the API would return one, never a real credential. */
const SAMPLE_TEMPORARY_PASSWORD = "sample-temporary-password";

/** An in-memory stand-in for the team endpoints. */
function createDevApi() {
  let current: TeamResponse | null = null;
  let failure: Failure = "none";
  let added = 0;
  const update = (next: (team: TeamResponse) => TeamResponse): ApiResult<TeamResponse> => {
    if (failure !== "none") return FAILED[failure];
    if (current === null) return FAILED.unavailable;
    current = { ...next(current), refreshedAt: new Date().toISOString() };
    return { kind: "ok", data: current };
  };
  const respond = (next: (team: TeamResponse) => TeamResponse) => settle(update(next));
  const api: TeamApi = {
    changeRole: (memberId, role) => respond((t) => withRole(t, memberId, role)),
    declineJoin: (id) => respond((t) => withoutRequest(t, id)),
    acceptJoin: (id, role) =>
      respond((t) => {
        const request = t.joinRequests.find((r) => r.id === id);
        if (!request) return t;
        const member = {
          id: request.id,
          userId: request.userId,
          name: request.name,
          email: request.email,
          role,
          joinedAt: new Date().toISOString(),
        };
        return { ...withoutRequest(t, id), members: [...t.members, member] };
      }),
    addMember: ({ name, email, role }) => {
      const result = update((t) => {
        added += 1;
        const id = `7c3d4e5f-6a7b-4c8d-9e0f-${String(100 + added).padStart(12, "0")}`;
        return {
          ...t,
          members: [...t.members, { id, userId: id, name, email, role, joinedAt: new Date().toISOString() }],
        };
      });
      return settle(
        result.kind === "ok"
          ? { kind: "ok", data: { team: result.data, temporaryPassword: SAMPLE_TEMPORARY_PASSWORD } }
          : result,
      );
    },
  };
  return {
    api,
    sync: (team: TeamResponse | null) => {
      current = team;
    },
    setFailure: (next: Failure) => {
      failure = next;
    },
  };
}

/**
 * Development only (the Team page never renders this in a production build;
 * CI checks the build for DEV_FIXTURE_MARKER): the real account, a fictional
 * populated team, a team of one, loading and unavailable, and a switch that
 * makes every change fail, be denied or conflict, to check that the previous
 * state comes back. English only, like the other dev previews.
 */
export function TeamDevPreview(props: TeamViewProps) {
  const [mode, setMode] = useState<Mode>("real");
  const [failure, setFailure] = useState<Failure>("none");
  const [dev] = useState(createDevApi);
  const ids = { mode: useId(), failure: useId() };

  const state: TeamState = useMemo(() => {
    const now = new Date();
    switch (mode) {
      case "real":
        return props.state;
      case "loading":
        return { status: "loading" };
      case "error":
        return { status: "error", lastRefreshedAt: new Date(now.getTime() - 3_600_000).toISOString() };
      case "noAccess":
        return { status: "ready", data: null };
      default:
        return { status: "ready", data: sampleTeam(mode, props.me, now) };
    }
  }, [mode, props.state, props.me]);
  useEffect(() => dev.sync(state.status === "ready" ? state.data : null), [dev, state]);
  useEffect(() => dev.setFailure(failure), [dev, failure]);
  const real = mode === "real";

  return (
    <div data-dev-fixture={real ? undefined : DEV_FIXTURE_MARKER}>
      <TeamView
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
          className="w-44"
          options={MODES.map((m) => ({ value: m.id, label: m.label }))}
          value={mode}
          onChange={setMode}
        />
        <label htmlFor={ids.failure} className="sr-only">
          Change outcome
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
