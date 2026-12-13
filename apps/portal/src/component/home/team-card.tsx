"use client";

import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { PARTNER_ROLES } from "@melp/contracts";
import { InfoDot } from "../../components/corbel/components/info-dot";
import { Land } from "../../components/corbel/components/land";
import { HREF } from "../../components/shell/nav";
import { Link } from "../../i18n/navigation";
import { initialsOf } from "../../lib/initials";
import { memberRows, type Me } from "../team/team-model";
import type { TeamState } from "../team/team-view";

/** Faces shown before the rest collapse into a "+n" badge, so the row stays one line at the card's narrowest. */
const FACES_SHOWN = 5;

export type HomeTeam = Readonly<{ state: TeamState; me: Me }>;

function Faces({ rows }: Readonly<{ rows: ReturnType<typeof memberRows> }>) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const extra = rows.length - FACES_SHOWN;
  return (
    <ul className="flex items-center" aria-label={t("teamFaces")}>
      {rows.slice(0, FACES_SHOWN).map((m) => (
        <li key={m.key} className="-ms-2 first:ms-0">
          <span className="m-av h-9 w-9 text-[12px] shadow-[0_0_0_2px_var(--cb-surface)]" title={m.name}>
            <span aria-hidden="true">{initialsOf(m.name, locale)}</span>
            <span className="sr-only">{m.name}</span>
          </span>
        </li>
      ))}
      {extra > 0 && (
        <li className="-ms-2">
          <span className="cb-well grid h-9 w-9 place-items-center rounded-full text-[11.5px] font-semibold shadow-[0_0_0_2px_var(--cb-surface)]">
            <span aria-hidden="true">+{new Intl.NumberFormat(locale).format(extra)}</span>
            <span className="sr-only">{t("teamMembers", { count: extra })}</span>
          </span>
        </li>
      )}
    </ul>
  );
}

/**
 * Who the partner works with, compact enough to sit under the deal mix: the
 * team's faces, how many hold each role, and join requests waiting. Reads
 * the same source as the Team page (team-source.ts): without a team source it
 * shows the signed-in person from the account record, as that page does.
 */
export function TeamCard({ team, className = "" }: Readonly<{ team: HomeTeam; className?: string }>) {
  const t = useTranslations("Home");
  const tRoles = useTranslations("Roles");
  const locale = useLocale();
  const num = new Intl.NumberFormat(locale);
  const { state, me } = team;
  const data = state.status === "ready" ? state.data : null;
  const rows = memberRows(data, me, locale);
  let body;
  if (state.status === "loading") {
    body = <div className="cb-well h-24 animate-pulse rounded-2xl motion-reduce:animate-none" aria-hidden="true" />;
  } else if (state.status === "error") {
    body = (
      <p className="cb-muted cb-well rounded-2xl p-4 text-[13px]" role="status">
        {t("teamUnavailable")}
      </p>
    );
  } else {
    body = (
      <>
        <Faces rows={rows} />
        <dl className="mt-3.5 grid gap-0.5">
          {PARTNER_ROLES.map((role) => {
            const count = rows.filter((m) => m.role === role).length;
            if (count === 0) return null;
            return (
              <div key={role} className="flex items-center justify-between gap-2 py-1.5 text-[12.5px]">
                <dt className="cb-muted">{tRoles(role)}</dt>
                <dd className="font-semibold">{num.format(count)}</dd>
              </div>
            );
          })}
        </dl>
      </>
    );
  }
  return (
    <Land
      i={5}
      className={`cb-pane p-5 max-sm:p-4 ${className}`}
      label={t("teamTitle")}
      aria-busy={state.status === "loading"}
    >
      <header className="mb-3.5 flex min-h-8 flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          {t("teamTitle")} <InfoDot text={t("teamTip")} />
        </h2>
        {state.status === "ready" && (
          <span className="cb-faint text-[12.5px]">{t("teamMembers", { count: rows.length })}</span>
        )}
      </header>
      {body}
      <footer className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-(--cb-line) pt-3">
        {/* Only a team source knows about join requests; the account record alone says nothing either way. */}
        <span className="cb-faint text-[12.5px]">
          {data ? t("teamRequests", { count: data.joinRequests.length }) : null}
        </span>
        <Link
          href={HREF.team}
          className="inline-flex items-center gap-1 text-[12.5px] font-semibold underline decoration-(--cb-line-2) underline-offset-[3px] hover:decoration-current"
        >
          {t("teamManage")}
          <ChevronRight size={15} className="rtl:-scale-x-100" aria-hidden="true" />
        </Link>
      </footer>
    </Land>
  );
}
