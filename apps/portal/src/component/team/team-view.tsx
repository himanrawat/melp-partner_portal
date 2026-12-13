"use client";

import { useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { AddMemberRequest, BasicRole, JoinRequest, TeamResponse } from "@melp/contracts";
import { Land } from "../../components/corbel/components/land";
import { navFor } from "../../components/shell/nav";
import { useDateFormat } from "../format/use-date-format";
import { StatePanel } from "../state/state-panel";
import { RetryButton } from "../state/retry-button";
import type { ApiResult } from "../../lib/api/result";
import { AddMemberCard } from "./add-member-card";
import { JoinRequestsCard, REQUESTS_HEADING_ID, acceptButtonId } from "./join-requests-card";
import { MEMBERS_HEADING_ID, MembersCard } from "./members-card";
import { teamApi, type TeamApi } from "./team-api";
import {
  PARTNER_ROLES,
  adminNames,
  alreadyInvolved,
  canManage,
  failureKey,
  memberRows,
  savingMembers,
  withPending,
  withProblem,
  type FailureKey,
  type Me,
  type MemberRow,
  type PendingChange,
  type Problems,
} from "./team-model";

/**
 * What the Team page shows. `ready` with `data: null` means there is no team
 * source: the API refused it to a role without the team permission, so the
 * page shows its no-access state.
 */
export type TeamState =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; data: TeamResponse | null }>
  | Readonly<{ status: "error"; lastRefreshedAt: string | null }>;

export type TeamViewProps = Readonly<{
  state: TeamState;
  me: Me;
  onRetry?: () => void;
  /** Replaced in the development preview; production uses the API. */
  api?: TeamApi;
}>;

export function TeamView({ state, me, onRetry, api = teamApi }: TeamViewProps) {
  if (state.status === "loading") return <Skeleton />;
  if (state.status === "error") return <Unavailable lastRefreshedAt={state.lastRefreshedAt} onRetry={onRetry} />;
  if (state.data === null) return <NoAccess />;
  return <Team initial={state.data} me={me} api={api} />;
}

/** A local id for a change still waiting for the API. */
const PENDING_PREFIX = "pending-";

/** Focus after a decided request leaves the list: the list's heading, or the members heading once it is empty. */
function focusAfterDecision(remaining: number) {
  requestAnimationFrame(() =>
    document.getElementById(remaining > 0 ? REQUESTS_HEADING_ID : MEMBERS_HEADING_ID)?.focus(),
  );
}

function Team({ initial, me, api }: Readonly<{ initial: TeamResponse; me: Me; api: TeamApi }>) {
  const locale = useLocale();
  const t = useTranslations("Team");
  const tRoles = useTranslations("Roles");
  /** The team as the API last confirmed it. */
  const [confirmed, setConfirmed] = useState(initial);
  const [pending, setPending] = useState<readonly PendingChange[]>([]);
  const [rowProblems, setRowProblems] = useState<Problems>(new Map());
  const [requestProblems, setRequestProblems] = useState<Problems>(new Map());
  const [addFailure, setAddFailure] = useState<FailureKey | null>(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState("");
  const counter = useRef(0);
  /** Changes reach the API one after another, so each response already includes the earlier ones. */
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const team = withPending(confirmed, pending);
  const rows = memberRows(team, me, locale);
  // who can act on a denial comes from the confirmed team, never from changes still pending
  const admins = adminNames(memberRows(confirmed, me, locale));
  const manage = canManage(me.role);
  const requests = team?.joinRequests ?? [];
  const allowMembers = team?.allowMembers ?? false;

  /** Sends a request after any earlier one; a thrown request counts as unavailable, so the queue keeps going. */
  const send = <T,>(request: () => Promise<ApiResult<T>>): Promise<ApiResult<T>> => {
    const sent = queue.current.then(request).catch((): ApiResult<T> => ({ kind: "unavailable" }));
    queue.current = sent;
    return sent;
  };

  /** Shows a change at once, sends it, and keeps it only if the API confirms it. */
  const run = async (change: PendingChange, request: () => Promise<ApiResult<TeamResponse>>) => {
    setPending((list) => [...list, change]);
    const result = await send(request);
    if (result.kind === "ok") setConfirmed(result.data);
    setPending((list) => list.filter((c) => c.id !== change.id));
    return result;
  };
  const nextId = () => {
    counter.current += 1;
    return `${PENDING_PREFIX}${counter.current}`;
  };

  /** Shows the new role at once; drops it again if the save fails. */
  const changeRole = async (row: MemberRow, role: BasicRole) => {
    if (row.memberId === null || role === row.role) return;
    const memberId = row.memberId;
    setRowProblems((p) => withProblem(p, row.key, null));
    setNotice("");
    const result = await run({ kind: "role", id: nextId(), memberId, role }, () => api.changeRole(memberId, role));
    if (result.kind === "ok") setNotice(t("roleSaved", { name: row.name, role: tRoles(role) }));
    else setRowProblems((p) => withProblem(p, row.key, failureKey(result)));
  };

  /** Hides the request at once; brings it back, with focus on it, if the decision fails. */
  const decide = async (request: JoinRequest, accepted: boolean, call: () => Promise<ApiResult<TeamResponse>>) => {
    setRequestProblems((p) => withProblem(p, request.id, null));
    setNotice("");
    focusAfterDecision(requests.length - 1);
    const result = await run({ kind: "decide", id: nextId(), requestId: request.id }, call);
    if (result.kind === "ok") {
      setNotice(t(accepted ? "requestAccepted" : "requestDeclined", { name: request.name }));
      return;
    }
    setRequestProblems((p) => withProblem(p, request.id, failureKey(result)));
    requestAnimationFrame(() => document.getElementById(acceptButtonId(request.id))?.focus());
  };

  /** Adds the member; resolves to the temporary password to show once, or null when it failed. */
  const add = async (request: AddMemberRequest): Promise<string | null> => {
    setAdding(true);
    setAddFailure(null);
    setNotice("");
    const result = await send(() => api.addMember(request));
    setAdding(false);
    if (result.kind !== "ok") {
      setAddFailure(failureKey(result));
      return null;
    }
    setConfirmed(result.data.team);
    return result.data.temporaryPassword;
  };

  return (
    <div className="@container">
      <p role="status" className="sr-only">
        {notice}
      </p>
      <div className="grid grid-cols-12 items-start gap-4 max-sm:gap-3">
        <div className="col-span-12 grid gap-4 max-sm:gap-3 @[1100px]:col-span-8">
          <JoinRequestsCard
            requests={requests}
            allowMembers={allowMembers}
            problems={requestProblems}
            admins={admins}
            onAccept={(request, role) => void decide(request, true, () => api.acceptJoin(request.id, role))}
            onDecline={(request) => void decide(request, false, () => api.declineJoin(request.id))}
          />
          <MembersCard
            rows={rows}
            manage={manage}
            saving={savingMembers(pending)}
            problems={rowProblems}
            admins={admins}
            onRole={(row, role) => void changeRole(row, role)}
          />
        </div>
        <div className="col-span-12 grid gap-4 max-sm:gap-3 @[1100px]:col-span-4">
          <SidePanel manage={manage} allowMembers={allowMembers} admins={admins}>
            <AddMemberCard
              busy={adding}
              failure={addFailure}
              admins={admins}
              isTaken={(email) => alreadyInvolved(team, me, email)}
              onAdd={add}
            />
          </SidePanel>
          <RoleGuide />
          <Freshness at={confirmed.refreshedAt} />
        </div>
      </div>
    </div>
  );
}

type SidePanelProps = Readonly<{
  manage: boolean;
  allowMembers: boolean;
  admins: readonly string[];
  children: ReactNode;
}>;

/** The add-member form for an admin of an organization Melp allows members; otherwise who can add people. */
function SidePanel({ manage, allowMembers, admins, children }: SidePanelProps) {
  const t = useTranslations("Team");
  if (!manage) return <ReadOnlyNote admins={admins} />;
  if (allowMembers) return <>{children}</>;
  return (
    <Land i={1} className="cb-pane p-5 text-[13px] leading-relaxed">
      <p className="font-semibold">{t("membersNotAllowedTitle")}</p>
      <p className="cb-muted mt-1">{t("membersNotAllowedBody")}</p>
    </Land>
  );
}

/** For a member who cannot manage the team: who can. */
function ReadOnlyNote({ admins }: Readonly<{ admins: readonly string[] }>) {
  const t = useTranslations("Team");
  const list = new Intl.ListFormat(useLocale(), { type: "conjunction" });
  return (
    <Land i={1} className="cb-pane p-5 text-[13px] leading-relaxed">
      <p className="font-semibold">{t("readOnlyTitle")}</p>
      <p className="cb-muted mt-1">
        {admins.length > 0 ? t("whoCanAct", { names: list.format(admins) }) : t("whoCanActUnknown")}
      </p>
    </Land>
  );
}

/** What each role opens, read from the navigation rules so the two never disagree. */
function RoleGuide() {
  const t = useTranslations("Team");
  const tRoles = useTranslations("Roles");
  const tNav = useTranslations("Nav");
  const list = new Intl.ListFormat(useLocale(), { type: "conjunction" });
  return (
    <Land i={3} className="cb-pane p-5 max-sm:p-4" aria-labelledby="team-roles">
      <h2 id="team-roles" className="text-[15px] font-semibold">
        {t("rolesTitle")}
      </h2>
      <dl className="mt-1">
        {PARTNER_ROLES.map((role) => (
          <div key={role} className="border-t border-(--cb-line) py-2.5 text-[13px] first:border-t-0">
            <dt className="font-semibold">{tRoles(role)}</dt>
            <dd className="cb-muted mt-0.5">
              {t("roleOpens", { pages: list.format(navFor(role).map((page) => tNav(page))) })}
            </dd>
          </div>
        ))}
      </dl>
      <p className="cb-faint mt-2 text-[12px]">{t("rolesNote")}</p>
    </Land>
  );
}

function Freshness({ at }: Readonly<{ at: string }>) {
  const t = useTranslations("Team");
  const fmt = useDateFormat();
  return (
    <p className="cb-faint px-1 text-[12px]">
      <time dateTime={at}>{t("refreshed", { time: fmt.moment(at) })}</time>
    </p>
  );
}

function Skeleton() {
  const t = useTranslations("Team");
  return (
    <div role="status" aria-label={t("loading")} className="@container">
      <div className="grid grid-cols-12 gap-4 max-sm:gap-3" aria-hidden="true">
        <div className="cb-pane col-span-12 grid gap-3 p-5 @[1100px]:col-span-8">
          <div className="cb-well h-5 w-36 animate-pulse rounded-full" />
          {["a", "b", "c"].map((k) => (
            <div key={k} className="cb-well h-14 animate-pulse rounded-2xl" />
          ))}
        </div>
        <div className="cb-pane cb-hatch col-span-12 h-64 rounded-[22px] @[1100px]:col-span-4" />
      </div>
    </div>
  );
}

/** A role without the team permission opened Team directly: who can manage it instead. */
function NoAccess() {
  const t = useTranslations("Team");
  return (
    <Land immediate className="cb-pane max-w-3xl p-6 max-sm:p-5">
      <StatePanel kind="noAccess" title={t("noAccessTitle")} description={t("noAccessBody")} />
    </Land>
  );
}

function Unavailable({ lastRefreshedAt, onRetry }: Readonly<{ lastRefreshedAt: string | null; onRetry?: () => void }>) {
  const t = useTranslations("Team");
  const tCommon = useTranslations("Common");
  const fmt = useDateFormat();
  return (
    <Land immediate className="cb-pane max-w-3xl p-6 max-sm:p-5">
      <StatePanel
        kind="loadFailed"

        live
        title={t("errorTitle")}
        description={t("errorBody")}
        actions={onRetry ? <RetryButton label={tCommon("retry")} onRetry={onRetry} /> : undefined}
        detail={
          lastRefreshedAt === null ? (
            t("neverRefreshed")
          ) : (
            <time dateTime={lastRefreshedAt}>{t("lastRefresh", { time: fmt.moment(lastRefreshedAt) })}</time>
          )
        }
      />
    </Land>
  );
}
