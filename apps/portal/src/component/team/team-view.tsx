"use client";

import { useRef, useState } from "react";
import { CircleAlert, RotateCw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { TeamInvitation, TeamResponse } from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { navFor, type PartnerRole } from "../../components/shell/nav";
import { useDateFormat } from "../format/use-date-format";
import type { ApiResult } from "../../lib/api/result";
import { InviteCard, PENDING_HEADING_ID, PendingInvitations, cancelButtonId } from "./invite-card";
import { MEMBERS_HEADING_ID, MembersCard } from "./members-card";
import { teamApi, type TeamApi } from "./team-api";
import { PARTNER_ROLES, adminNames, alreadyInvolved, canManage, failureKey, memberRows, savingMembers, sendingInvitations, withPending, withProblem, type FailureKey, type Me, type MemberRow, type PendingChange, type Problems } from "./team-model";

/**
 * What the Team page shows. `ready` with `data: null` means there is no team
 * source yet (before backend phase B-3): the signed-in person is listed from
 * the account record, and invitations can be tried but are not yet delivered.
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
  return <Team initial={state.data} me={me} api={api} />;
}

/** A local id for a change, and for an invitation shown while it is being sent. */
const PENDING_PREFIX = "pending-";

/** Focus after a cancelled invitation leaves the list: the list's heading, or the members heading once it is empty. */
function focusAfterCancel(remaining: number) {
  requestAnimationFrame(() => document.getElementById(remaining > 0 ? PENDING_HEADING_ID : MEMBERS_HEADING_ID)?.focus());
}

function Team({ initial, me, api }: Readonly<{ initial: TeamResponse | null; me: Me; api: TeamApi }>) {
  const locale = useLocale();
  const t = useTranslations("Team");
  const tRoles = useTranslations("Roles");
  /** The team as the API last confirmed it. */
  const [confirmed, setConfirmed] = useState(initial);
  const [pending, setPending] = useState<readonly PendingChange[]>([]);
  const [rowProblems, setRowProblems] = useState<Problems>(new Map());
  const [inviteFailure, setInviteFailure] = useState<FailureKey | null>(null);
  const [pendingProblems, setPendingProblems] = useState<Problems>(new Map());
  const [notice, setNotice] = useState("");
  const counter = useRef(0);
  /** Changes reach the API one after another, so each response already includes the earlier ones. */
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const team = withPending(confirmed, pending);
  const extraInvites = sendingInvitations(pending);
  const rows = memberRows(team, me, locale);
  // who can act on a denial comes from the confirmed team, never from changes still pending
  const admins = adminNames(memberRows(confirmed, me, locale));
  const manage = canManage(me.role);
  const invitations = [...(team?.invitations ?? []), ...extraInvites];
  const busyInvites = new Set(extraInvites.map((i) => i.id));
  const inviteBusy = extraInvites.length > 0;

  /** Shows a change at once, sends it after any earlier one, and keeps it only if the API confirms it. */
  const run = async (change: PendingChange, send: () => Promise<ApiResult<TeamResponse>>) => {
    setPending((list) => [...list, change]);
    // a thrown request counts as unavailable, so the queue keeps going
    const sent = queue.current.then(send).catch((): ApiResult<TeamResponse> => ({ kind: "unavailable" }));
    queue.current = sent;
    const result = await sent;
    if (result.kind === "ok") setConfirmed(result.data);
    setPending((list) => list.filter((c) => c.id !== change.id));
    return result;
  };
  const nextId = () => {
    counter.current += 1;
    return `${PENDING_PREFIX}${counter.current}`;
  };

  /** Shows the new role at once; drops it again if the save fails. */
  const changeRole = async (row: MemberRow, role: PartnerRole) => {
    if (row.memberId === null || role === row.role) return;
    const memberId = row.memberId;
    setRowProblems((p) => withProblem(p, row.key, null));
    setNotice("");
    const result = await run({ kind: "role", id: nextId(), memberId, role }, () => api.changeRole(memberId, role));
    if (result.kind === "ok") setNotice(t("roleSaved", { name: row.name, role: tRoles(role) }));
    else setRowProblems((p) => withProblem(p, row.key, failureKey(result)));
  };

  /** Lists the invitation as sending; removes it again if the invite fails. */
  const invite = async (email: string, role: PartnerRole): Promise<boolean> => {
    const id = nextId();
    const now = new Date().toISOString();
    const invitation: TeamInvitation = { id, email, role, invitedAt: now, invitedBy: null, expiresAt: now };
    setInviteFailure(null);
    setNotice("");
    const result = await run({ kind: "invite", id, invitation }, () => api.invite({ email, role }));
    if (result.kind === "ok") {
      setNotice(t("inviteSent", { email }));
      return true;
    }
    setInviteFailure(failureKey(result));
    return false;
  };

  /** Hides the invitation at once; brings it back, with focus on it, if cancelling fails. */
  const cancel = async (invitation: TeamInvitation) => {
    if (team === null) return;
    setPendingProblems((p) => withProblem(p, invitation.id, null));
    setNotice("");
    focusAfterCancel(invitations.length - 1);
    const result = await run({ kind: "cancel", id: nextId(), invitationId: invitation.id }, () => api.cancelInvitation(invitation.id));
    if (result.kind === "ok") {
      setNotice(t("cancelled", { email: invitation.email }));
      return;
    }
    setPendingProblems((p) => withProblem(p, invitation.id, failureKey(result)));
    requestAnimationFrame(() => document.getElementById(cancelButtonId(invitation.id))?.focus());
  };

  return (
    <div className="@container">
      <p role="status" className="sr-only">{notice}</p>
      <div className="grid grid-cols-12 items-start gap-4 max-sm:gap-3">
        <div className="col-span-12 grid gap-4 max-sm:gap-3 @[1100px]:col-span-8">
          <MembersCard rows={rows} manage={manage} saving={savingMembers(pending)} problems={rowProblems} admins={admins} connected={team !== null} onRole={(row, role) => void changeRole(row, role)} />
          <PendingInvitations invitations={invitations} busy={busyInvites} manage={manage} problems={pendingProblems} admins={admins} onCancel={(inv) => void cancel(inv)} />
        </div>
        <div className="col-span-12 grid gap-4 max-sm:gap-3 @[1100px]:col-span-4">
          {manage
            ? <InviteCard busy={inviteBusy} failure={inviteFailure} admins={admins} isTaken={(email) => alreadyInvolved(team, me, email) || extraInvites.some((i) => i.email.toLocaleLowerCase() === email.trim().toLocaleLowerCase())} onInvite={invite} />
            : <ReadOnlyNote admins={admins} />}
          <RoleGuide />
          {confirmed !== null && <Freshness at={confirmed.refreshedAt} />}
        </div>
      </div>
    </div>
  );
}

/** For a member who cannot manage the team: who can. */
function ReadOnlyNote({ admins }: Readonly<{ admins: readonly string[] }>) {
  const t = useTranslations("Team");
  const list = new Intl.ListFormat(useLocale(), { type: "conjunction" });
  return (
    <Land i={1} className="cb-pane p-5 text-[13px] leading-relaxed">
      <p className="font-semibold">{t("readOnlyTitle")}</p>
      <p className="cb-muted mt-1">{admins.length > 0 ? t("whoCanAct", { names: list.format(admins) }) : t("whoCanActUnknown")}</p>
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
      <h2 id="team-roles" className="text-[15px] font-semibold">{t("rolesTitle")}</h2>
      <dl className="mt-1">
        {PARTNER_ROLES.map((role) => (
          <div key={role} className="border-t border-(--cb-line) py-2.5 text-[13px] first:border-t-0">
            <dt className="font-semibold">{tRoles(role)}</dt>
            <dd className="cb-muted mt-0.5">{t("roleOpens", { pages: list.format(navFor(role).map((page) => tNav(page))) })}</dd>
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
  return <p className="cb-faint px-1 text-[12px]"><time dateTime={at}>{t("refreshed", { time: fmt.moment(at) })}</time></p>;
}

function Skeleton() {
  const t = useTranslations("Team");
  return (
    <div role="status" aria-label={t("loading")} className="@container">
      <div className="grid grid-cols-12 gap-4 max-sm:gap-3" aria-hidden="true">
        <div className="cb-pane col-span-12 grid gap-3 p-5 @[1100px]:col-span-8">
          <div className="cb-well h-5 w-36 animate-pulse rounded-full" />
          {["a", "b", "c"].map((k) => <div key={k} className="cb-well h-14 animate-pulse rounded-2xl" />)}
        </div>
        <div className="cb-pane cb-hatch col-span-12 h-64 rounded-[22px] @[1100px]:col-span-4" />
      </div>
    </div>
  );
}

function Unavailable({ lastRefreshedAt, onRetry }: Readonly<{ lastRefreshedAt: string | null; onRetry?: () => void }>) {
  const t = useTranslations("Team");
  const tCommon = useTranslations("Common");
  const fmt = useDateFormat();
  return (
    <Land immediate className="cb-pane flex max-w-3xl flex-wrap items-start gap-3 p-6">
      <span className="cb-well grid h-10 w-10 flex-none place-items-center rounded-xl text-(--m-red-700)"><CircleAlert size={19} strokeWidth={1.6} aria-hidden="true" /></span>
      <div role="status" className="min-w-0 flex-1">
        <h2 className="text-[15px] font-semibold">{t("errorTitle")}</h2>
        <p className="cb-muted mt-0.5 text-[13px] leading-relaxed">{t("errorBody")}</p>
        <p className="cb-faint mt-1.5 text-[12px]">
          {lastRefreshedAt === null
            ? t("neverRefreshed")
            : <time dateTime={lastRefreshedAt}>{t("lastRefresh", { time: fmt.moment(lastRefreshedAt) })}</time>}
        </p>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="m-btn self-center">
          <RotateCw size={14} aria-hidden="true" />{tCommon("retry")}
        </button>
      )}
    </Land>
  );
}
