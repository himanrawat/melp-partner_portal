import type { TeamInvitation, TeamMember, TeamResponse } from "@melp/contracts/draft";
import { PARTNER_ROLES } from "@melp/contracts";
import type { PartnerRole } from "../../components/shell/nav";
import type { ApiResult } from "../../lib/api/result";

export { PARTNER_ROLES };

/** The signed-in person, from the account record the shell already loaded. */
export type Me = Readonly<{ userId: string; name: string; email: string; role: PartnerRole }>;

/** One row of the members list. `joinedAt` is null when only the account record is known. */
export type MemberRow = Readonly<{
  key: string;
  memberId: string | null;
  name: string;
  email: string;
  role: PartnerRole;
  joinedAt: string | null;
  isYou: boolean;
}>;

/**
 * Members to show. Without a team source (before B-3) the list holds only
 * the signed-in person, from real account data; never sample colleagues.
 */
export function memberRows(team: TeamResponse | null, me: Me, locale: string): readonly MemberRow[] {
  if (team === null) {
    return [{ key: me.userId, memberId: null, name: me.name, email: me.email, role: me.role, joinedAt: null, isYou: true }];
  }
  const rows = team.members.map((m: TeamMember) => ({
    key: m.id, memberId: m.id, name: m.name, email: m.email, role: m.role, joinedAt: m.joinedAt, isYou: m.userId === me.userId,
  }));
  // you first, then by name in the reader's language
  const collator = new Intl.Collator(locale);
  return [...rows].sort((a, b) => Number(b.isYou) - Number(a.isYou) || collator.compare(a.name, b.name));
}

/** Who may invite and change roles. Presentation only, as in nav.ts: the API decides. */
export function canManage(role: PartnerRole): boolean {
  return role === "partner_admin";
}

/** Names of the partner admins, to say who can act on a denied change. */
export function adminNames(rows: readonly MemberRow[]): readonly string[] {
  return rows.filter((r) => r.role === "partner_admin").map((r) => r.name);
}

/** The team with one member's role changed: shown at once, and restored if the save fails. */
export function withRole(team: TeamResponse, memberId: string, role: PartnerRole): TeamResponse {
  return { ...team, members: team.members.map((m) => (m.id === memberId ? { ...m, role } : m)) };
}

/** The team without one invitation: shown at once while it is cancelled. */
export function withoutInvitation(team: TeamResponse, id: string): TeamResponse {
  return { ...team, invitations: team.invitations.filter((i) => i.id !== id) };
}

/** The same address, ignoring case, so a second invite to someone already asked is caught early. */
export function alreadyInvolved(team: TeamResponse | null, me: Me, email: string): boolean {
  const target = email.trim().toLocaleLowerCase();
  const emails = team === null
    ? [me.email]
    : [...team.members.map((m) => m.email), ...team.invitations.map((i: TeamInvitation) => i.email)];
  return emails.some((e) => e.toLocaleLowerCase() === target);
}

/** Message key (namespace Team) explaining why a change did not go through. */
export type FailureKey = "failSession" | "failDenied" | "failConflict" | "failInvalid" | "failUnavailable";

export function failureKey(result: Exclude<ApiResult<unknown>, { kind: "ok" }>): FailureKey {
  if (result.kind === "unauthenticated") return "failSession";
  if (result.kind === "unavailable") return "failUnavailable";
  if (result.status === 403) return "failDenied";
  if (result.status === 409) return "failConflict";
  if (result.status === 400 || result.status === 422) return "failInvalid";
  return "failUnavailable";
}

/**
 * A change waiting for the API. The page shows the last confirmed team with
 * every pending change laid over it, so a failure drops only its own change
 * and a response never erases another change still in flight.
 */
export type PendingChange =
  | Readonly<{ kind: "role"; id: string; memberId: string; role: PartnerRole }>
  | Readonly<{ kind: "cancel"; id: string; invitationId: string }>
  | Readonly<{ kind: "invite"; id: string; invitation: TeamInvitation }>;

/** The confirmed team with the pending role changes and cancellations shown. */
export function withPending(team: TeamResponse | null, pending: readonly PendingChange[]): TeamResponse | null {
  if (team === null) return null;
  return pending.reduce((shown, change) => {
    if (change.kind === "role") return withRole(shown, change.memberId, change.role);
    if (change.kind === "cancel") return withoutInvitation(shown, change.invitationId);
    return shown;
  }, team);
}

/** Invitations still being sent, listed after the saved ones. */
export function sendingInvitations(pending: readonly PendingChange[]): readonly TeamInvitation[] {
  return pending.flatMap((change) => (change.kind === "invite" ? [change.invitation] : []));
}

/** Membership ids whose role change is still being saved. */
export function savingMembers(pending: readonly PendingChange[]): ReadonlySet<string> {
  return new Set(pending.flatMap((change) => (change.kind === "role" ? [change.memberId] : [])));
}

/** Failed changes by member or invitation id: each shows with its own item until that item changes again. */
export type Problems = ReadonlyMap<string, FailureKey>;

/** The problems with one entry set, or cleared when `failure` is null. */
export function withProblem(problems: Problems, id: string, failure: FailureKey | null): Problems {
  const next = new Map(problems);
  if (failure === null) next.delete(id);
  else next.set(id, failure);
  return next;
}
