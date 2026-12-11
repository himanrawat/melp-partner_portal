import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ArrowUpRight } from "lucide-react";
import { Link } from "../../../../../i18n/navigation";
import { navFor } from "../../../../../components/shell/nav";
import { PageTitle } from "../../../../../components/shell/page-title";
import { teamPreviewEnabled } from "../../../../../lib/feature-flags";
import { SignOutButton } from "../../../../../components/shell/sign-out-button";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";
import { Land } from "../../../../../components/corbel/components/land";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Settings"))("title") };
}

const STATUS_KEY = { pending: "statusPending", approved: "statusApproved", rejected: "statusRejected" } as const;

function Row({ label, value, ltr = false }: Readonly<{ label: string; value: string; ltr?: boolean }>) {
  return (
    <div className="grid gap-0.5 border-t border-(--m-line) py-3 first:border-t-0 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
      <dt className="m-muted text-[13px] font-semibold">{label}</dt>
      <dd className="min-w-0 truncate font-medium" dir={ltr ? "auto" : undefined}>
        {value}
      </dd>
    </div>
  );
}

/** Profile and workspace details (read-only for now) and sign out. */
export default async function SettingsPage() {
  const t = await getTranslations("Settings");
  const tRoles = await getTranslations("Roles");
  return (
    <WorkspaceShell current="settings">
      {({ account, active }) => (
        <>
          <PageTitle title={t("title")} />
          <div className="grid max-w-3xl gap-4">
            <Land immediate className="cb-pane p-7" aria-labelledby="settings-profile">
              <h2 id="settings-profile" className="mb-2 text-[19px] font-bold tracking-[-0.02em]">
                {t("profile")}
              </h2>
              <dl>
                <Row label={t("name")} value={account.me.user.name} />
                <Row label={t("email")} value={account.me.user.email} ltr />
                <Row label={t("status")} value={t(STATUS_KEY[account.me.user.approvalStatus])} />
              </dl>
            </Land>
            <Land immediate className="cb-pane p-7" aria-labelledby="settings-workspace">
              <h2 id="settings-workspace" className="mb-2 text-[19px] font-bold tracking-[-0.02em]">
                {t("workspace")}
              </h2>
              <dl>
                <Row label={t("organization")} value={active.name} />
                <Row label={t("role")} value={tRoles(active.role)} />
              </dl>
              {navFor(active.role, { teamPreviewEnabled: teamPreviewEnabled(process.env.TEAM_PREVIEW_ENABLED) }).includes("team") && (
                <p className="m-muted mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-(--m-line) pt-3 text-[13.5px]">
                  {t("manageTeamBody")}
                  <Link href="/team" className="inline-flex items-center gap-1 font-semibold text-(--m-text) underline decoration-(--m-line-2) underline-offset-[3px]">
                    {t("manageTeam")}<ArrowUpRight size={14} className="rtl:-scale-x-100" aria-hidden="true" />
                  </Link>
                </p>
              )}
            </Land>
            <Land immediate className="cb-pane flex flex-wrap items-center justify-between gap-3 p-7" aria-labelledby="settings-session">
              <div className="grid gap-1">
                <h2 id="settings-session" className="text-[19px] font-bold tracking-[-0.02em]">
                  {t("session")}
                </h2>
                <p className="m-muted">{t("signOutBody")}</p>
              </div>
              <SignOutButton />
            </Land>
          </div>
        </>
      )}
    </WorkspaceShell>
  );
}
