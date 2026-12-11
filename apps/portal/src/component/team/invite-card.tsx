"use client";

import { useState, type SubmitEvent } from "react";
import { InviteRequestSchema, type TeamInvitation } from "@melp/contracts/draft";
import { useTranslations } from "next-intl";
import { Land } from "../../components/corbel/components/land";
import type { PartnerRole } from "../../components/shell/nav";
import { SelectMenu } from "../form/select-menu";
import { useDateFormat } from "../format/use-date-format";
import { RowAlert } from "./members-card";
import { PARTNER_ROLES, type FailureKey, type Problems } from "./team-model";

type InviteProps = Readonly<{
  busy: boolean;
  failure: FailureKey | null;
  admins: readonly string[];
  /** True when the address is already a member or invited. */
  isTaken: (email: string) => boolean;
  /** Resolves true when the invitation was saved, so the form can clear. */
  onInvite: (email: string, role: PartnerRole) => Promise<boolean>;
}>;

const FORM_ID = "team-invite";
type FieldError = "emailInvalid" | "emailTaken" | "roleMissing";
type Draft = Readonly<{ email: string; role: PartnerRole | "" }>;
const EMPTY_DRAFT: Draft = { email: "", role: "" };

/** Invite someone by work email with a role. The form keeps its values when the invite fails. */
export function InviteCard({ busy, failure, admins, isTaken, onInvite }: InviteProps) {
  const t = useTranslations("Team");
  const tRoles = useTranslations("Roles");
  /** Both fields in one state, so clearing after an invite can compare them with what was sent. */
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const { email, role } = draft;
  const [errors, setErrors] = useState<Partial<Record<"email" | "role", FieldError>>>({});

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    // the button stays focusable while sending (aria-disabled), so a repeat press is ignored here
    if (busy) return;
    const parsed = InviteRequestSchema.safeParse({ email: email.trim(), role });
    const found: Partial<Record<"email" | "role", FieldError>> = {};
    if (!InviteRequestSchema.shape.email.safeParse(email.trim()).success) found.email = "emailInvalid";
    else if (isTaken(email)) found.email = "emailTaken";
    if (!InviteRequestSchema.shape.role.safeParse(role).success) found.role = "roleMissing";
    setErrors(found);
    // focus after React commits the error text and aria-describedby, so the field is read with its reason
    const invalidField = found.email ? "email" : found.role && "role";
    if (invalidField) requestAnimationFrame(() => document.getElementById(`${FORM_ID}-${invalidField}`)?.focus());
    if (!parsed.success || Object.keys(found).length > 0) return;
    const sent = draft;
    if (!(await onInvite(parsed.data.email, parsed.data.role))) return;
    // clear only what was sent: a next invitation typed meanwhile stays
    setDraft((current) => (current.email === sent.email && current.role === sent.role ? EMPTY_DRAFT : current));
  };

  return (
    <Land i={1} className="cb-pane p-5 max-sm:p-4" aria-labelledby={`${FORM_ID}-title`}>
      <h2 id={`${FORM_ID}-title`} className="text-[17px] font-semibold tracking-[-0.015em]">{t("inviteTitle")}</h2>
      <p className="cb-faint mb-3 text-[12.5px]">{t("inviteBody")}</p>
      <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-3">
        <div className="grid gap-1.5">
          <label htmlFor={`${FORM_ID}-email`} className="text-[13px] font-semibold">{t("emailLabel")}</label>
          <input
            id={`${FORM_ID}-email`}
            className="m-input"
            type="email"
            autoComplete="off"
            dir="auto"
            required
            value={email}
            onChange={(e) => {
              const next = e.target.value;
              setDraft((current) => ({ ...current, email: next }));
            }}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? `${FORM_ID}-email-error` : undefined}
          />
          {errors.email && <span id={`${FORM_ID}-email-error`} className="text-[12px] font-semibold text-(--m-red-700)">{t(errors.email)}</span>}
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${FORM_ID}-role`} className="text-[13px] font-semibold">{t("roleLabel")}</label>
          <SelectMenu
            id={`${FORM_ID}-role`}
            options={PARTNER_ROLES.map((r) => ({ value: r, label: tRoles(r) }))}
            value={role}
            placeholder={t("choose")}
            required
            onChange={(next) => setDraft((current) => ({ ...current, role: next }))}
            invalid={Boolean(errors.role)}
            describedBy={errors.role ? `${FORM_ID}-role-error` : `${FORM_ID}-role-hint`}
          />
          {errors.role
            ? <span id={`${FORM_ID}-role-error`} className="text-[12px] font-semibold text-(--m-red-700)">{t(errors.role)}</span>
            : <span id={`${FORM_ID}-role-hint`} className="cb-faint text-[12px]">{t("roleHint")}</span>}
        </div>
        {failure && <RowAlert id={`${FORM_ID}-problem`} failure={failure} admins={admins} />}
        <div>
          <button type="submit" className="m-btn m-btn-primary aria-disabled:cursor-progress aria-disabled:opacity-60" aria-disabled={busy || undefined} aria-busy={busy || undefined}>{t(busy ? "inviting" : "invite")}</button>
        </div>
      </form>
    </Land>
  );
}

type PendingProps = Readonly<{
  invitations: readonly TeamInvitation[];
  /** Invitation ids not yet saved (shown as sending) or being cancelled. */
  busy: ReadonlySet<string>;
  manage: boolean;
  /** Cancellations that failed, by invitation id, each shown with its invitation. */
  problems: Problems;
  admins: readonly string[];
  onCancel: (invitation: TeamInvitation) => void;
}>;

export const PENDING_HEADING_ID = "team-pending";

/** Id of an invitation's cancel button, so focus can return to it when cancelling fails. */
export function cancelButtonId(invitationId: string): string {
  return `cancel-${invitationId}`;
}

/** Invitations not yet accepted; admins can cancel them. Hidden when there are none. */
export function PendingInvitations({ invitations, busy, manage, problems, admins, onCancel }: PendingProps) {
  const t = useTranslations("Team");
  const tRoles = useTranslations("Roles");
  const fmt = useDateFormat();
  // a failed cancellation brings its invitation back, so an empty list has no problem to show
  if (invitations.length === 0) return null;
  return (
    <Land i={2} className="cb-pane p-5 max-sm:p-4" aria-labelledby={PENDING_HEADING_ID}>
      {/* tabIndex -1: focus lands here after an invitation is cancelled; it is not a tab stop. The shared focus-visible outline shows it. */}
      <h2 id={PENDING_HEADING_ID} tabIndex={-1} className="text-[17px] font-semibold tracking-[-0.015em]">{t("pendingTitle")}</h2>
      <p className="cb-faint mb-1 text-[12.5px]">{t("pendingCount", { count: invitations.length })}</p>
      <ul className="grid">
        {invitations.map((inv) => {
          const sending = busy.has(inv.id);
          const problem = problems.get(inv.id);
          const problemId = `${cancelButtonId(inv.id)}-problem`;
          return (
            <li key={inv.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-(--cb-line) py-3 first:border-t-0">
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold" dir="auto">{inv.email}</p>
                <p className="cb-muted text-[12.5px]">
                  {tRoles(inv.role)}
                  {/* an invitation still being sent has no server dates yet */}
                  {!sending && <> · <time dateTime={inv.expiresAt}>{t("expires", { date: fmt.day(inv.expiresAt) })}</time></>}
                  {!sending && inv.invitedBy && <> · <span dir="auto">{t("invitedBy", { name: inv.invitedBy })}</span></>}
                </p>
              </div>
              {sending && <span role="status" className="cb-faint text-[12px]">{t("saving")}</span>}
              {!sending && manage && (
                <button id={cancelButtonId(inv.id)} type="button" className="m-btn h-8 px-3 text-[12.5px]" aria-describedby={problem ? problemId : undefined} onClick={() => onCancel(inv)}>
                  {t("cancelInvite")}<span className="sr-only"> {inv.email}</span>
                </button>
              )}
              {problem && <div className="basis-full"><RowAlert id={problemId} failure={problem} admins={admins} /></div>}
            </li>
          );
        })}
      </ul>
    </Land>
  );
}
