"use client";

import { CircleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Land } from "../../components/corbel/components/land";
import type { BasicRole } from "@melp/contracts";
import { initialsOf } from "../../lib/initials";
import { SelectMenu } from "../form/select-menu";
import { useDateFormat } from "../format/use-date-format";
import { StatePanel } from "../state/state-panel";
import { BASIC_ROLES, isBasicRole, type FailureKey, type MemberRow, type Problems } from "./team-model";

type Props = Readonly<{
  rows: readonly MemberRow[];
  manage: boolean;
  /** Members whose role is being saved. */
  saving: ReadonlySet<string>;
  /** Role changes that did not save, by row key, each shown under its member until that member's next change. */
  problems: Problems;
  admins: readonly string[];
  onRole: (row: MemberRow, role: BasicRole) => void;
}>;

export const MEMBERS_HEADING_ID = "team-members";

/** Everyone in the partner account and their role; admins change roles in place. */
export function MembersCard({ rows, manage, saving, problems, admins, onRole }: Props) {
  const t = useTranslations("Team");
  return (
    <Land i={0} className="cb-pane p-5 max-sm:p-4" aria-labelledby={MEMBERS_HEADING_ID}>
      <header className="mb-2 flex flex-wrap items-end justify-between gap-2">
        <div>
          {/* tabIndex -1: focus lands here when the last join request is decided; it is not a tab stop. The shared focus-visible outline shows it. */}
          <h2 id={MEMBERS_HEADING_ID} tabIndex={-1} className="text-[17px] font-semibold tracking-[-0.015em]">
            {t("membersTitle")}
          </h2>
          <p className="cb-faint text-[12.5px]">{t("memberCount", { count: rows.length })}</p>
        </div>
      </header>
      <ul className="grid">
        {rows.map((row) => (
          <Member
            key={row.key}
            row={row}
            manage={manage}
            saving={saving.has(row.key)}
            problem={problems.get(row.key) ?? null}
            admins={admins}
            onRole={onRole}
          />
        ))}
      </ul>
      {rows.length === 1 && (
        <StatePanel
          kind="empty"
          size="compact"
          headingLevel={3}
          className="mt-2 border-t border-(--cb-line) pt-3"
          title={t("onlyYou")}
          description={manage ? t("onlyYouAddBody") : undefined}
        />
      )}
    </Land>
  );
}

type MemberProps = Readonly<{
  row: MemberRow;
  manage: boolean;
  saving: boolean;
  problem: FailureKey | null;
  admins: readonly string[];
  onRole: (row: MemberRow, role: BasicRole) => void;
}>;

function Member({ row, manage, saving, problem, admins, onRole }: MemberProps) {
  const t = useTranslations("Team");
  const tRoles = useTranslations("Roles");
  const locale = useLocale();
  const fmt = useDateFormat();
  const selectId = `role-${row.key}`;
  const problemId = `${selectId}-problem`;
  // you cannot change your own role here, a row without a membership id cannot be saved, and Melp changes admins (ADR 0012)
  const editable = manage && !row.isYou && row.memberId !== null && isBasicRole(row.role);

  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-t border-(--cb-line) py-3.5 first:border-t-0 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
      <span className="m-av h-10 w-10 text-[13px]" aria-hidden="true">
        {initialsOf(row.name, locale)}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[14px] font-semibold" dir="auto">
          {row.name}
          {row.isYou && <span className="cb-faint font-medium"> · {t("you")}</span>}
        </p>
        <p className="cb-muted truncate text-[12.5px]" dir="auto">
          {row.email}
        </p>
        {row.joinedAt && (
          <p className="cb-faint text-[12px]">
            <time dateTime={row.joinedAt}>{t("joined", { date: fmt.day(row.joinedAt) })}</time>
          </p>
        )}
      </div>
      <div className="col-span-2 grid justify-items-start gap-1 sm:col-span-1 sm:justify-items-end">
        {editable ? (
          <>
            <label htmlFor={selectId} className="sr-only">
              {t("roleFor", { name: row.name })}
            </label>
            <SelectMenu
              id={selectId}
              size="sm"
              className="min-w-44"
              options={BASIC_ROLES.map((r) => ({ value: r, label: tRoles(r) }))}
              value={isBasicRole(row.role) ? row.role : ""}
              busy={saving}
              describedBy={problem ? problemId : undefined}
              onChange={(role) => onRole(row, role)}
            />
          </>
        ) : (
          <span className="cb-well rounded-full px-3 py-1 text-[12.5px] font-semibold">{tRoles(row.role)}</span>
        )}
        <span role="status" className="cb-faint text-[12px]">
          {saving ? t("saving") : ""}
        </span>
      </div>
      {problem && <RowAlert id={problemId} failure={problem} admins={admins} />}
    </li>
  );
}

/** A failed change: why, that the previous state is back, and who can act when it was denied. */
export function RowAlert({
  id,
  failure,
  admins,
}: Readonly<{ id: string; failure: FailureKey; admins: readonly string[] }>) {
  const t = useTranslations("Team");
  const list = new Intl.ListFormat(useLocale(), { type: "conjunction" });
  const who =
    failure === "failDenied"
      ? ` ${admins.length > 0 ? t("whoCanAct", { names: list.format(admins) }) : t("whoCanActUnknown")}`
      : "";
  return (
    <p role="alert" id={id} className="m-alert col-span-full text-[13px]">
      <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
      <span>
        {t(failure)} {t("restored")}
        {who}
      </span>
    </p>
  );
}
