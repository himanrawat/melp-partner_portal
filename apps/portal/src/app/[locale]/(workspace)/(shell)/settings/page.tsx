import type { ReactNode } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowUpRight } from "lucide-react";
import { Link } from "../../../../../i18n/navigation";
import { PayoutDetailsCard } from "../../../../../component/earnings/payout-details-card";
import { loadOnboarding } from "../../../../../component/onboarding/onboarding-source";
import { AppearanceSetting } from "../../../../../component/settings/appearance-setting";
import { LanguageSetting } from "../../../../../component/settings/language-setting";
import { AgreementCard, CompanyDetailsCard } from "../../../../../component/settings/partner-details";
import { ReadOnlyField } from "../../../../../component/settings/read-only-field";
import { SettingsTabs } from "../../../../../component/settings/settings-tabs";
import { StatePanel } from "../../../../../component/state/state-panel";
import { SetCard } from "../../../../../components/corbel/settings/form-controls";
import { HREF, navFor, settingsTabsFor, type SettingsTab } from "../../../../../components/shell/nav";
import { PageHead } from "../../../../../components/corbel/shell/page-head";
import { SignOutButton } from "../../../../../components/shell/sign-out-button";
import { WorkspaceShell, type WorkspaceContext } from "../../../../../components/shell/workspace-shell";
import { teamPreviewEnabled } from "../../../../../lib/feature-flags";
import { initialsOf } from "../../../../../lib/initials";
import { PALETTE_COOKIE, THEME_COOKIE, paletteFrom, themeFrom } from "../../../../../lib/appearance";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Settings"))("title") };
}

const STATUS_KEY = { pending: "statusPending", approved: "statusApproved", rejected: "statusRejected" } as const;

type Query = Promise<Readonly<Record<string, string | string[] | undefined>>>;

/** The tab named in the URL when this member has it, else the first. */
function tabFrom(value: unknown, tabs: readonly SettingsTab[]): SettingsTab {
  return tabs.find((tab) => tab === value) ?? tabs[0] ?? "profile";
}

async function ProfilePanel({ account, active }: Readonly<WorkspaceContext>) {
  const t = await getTranslations("Settings");
  const tRoles = await getTranslations("Roles");
  const locale = await getLocale();
  const { user } = account.me;
  return (
    <SetCard i={0} title={t("profile")} sub={t("profileSub")}>
      <div className="flex items-center gap-3.5">
        <span className="m-av h-14 w-14 text-[15px]" aria-hidden="true">
          {initialsOf(user.name, locale) || "?"}
        </span>
        <span className="grid min-w-0">
          <b className="truncate text-[16px] font-semibold">{user.name}</b>
          <small className="cb-faint truncate text-[12.5px]">
            {tRoles(active.role)} · {active.name}
          </small>
        </span>
      </div>
      <dl className="grid gap-3.5 sm:grid-cols-2">
        <ReadOnlyField label={t("name")}>{user.name}</ReadOnlyField>
        <ReadOnlyField label={t("email")} ltr>
          {user.email}
        </ReadOnlyField>
        <ReadOnlyField label={t("status")}>{t(STATUS_KEY[user.approvalStatus])}</ReadOnlyField>
      </dl>
      <p className="cb-faint text-[12px]">{t("profileHint")}</p>
    </SetCard>
  );
}

/** Payout details (ADR 0013): only rendered for roles whose tab list includes it (settingsTabsFor). */
async function PayoutPanel({ active }: Readonly<WorkspaceContext>) {
  const t = await getTranslations("Earnings");
  // The API sends payout details only to roles that manage them (null otherwise).
  const onboarding = await loadOnboarding();
  const record = onboarding.status === "ready" ? onboarding.data : null;
  if (!record?.payout) {
    return (
      <div className="cb-pane p-5 max-sm:p-4">
        <StatePanel kind="loadFailed" title={t("payoutDetailsTitle")} description={t("failUnavailable")} />
      </div>
    );
  }
  return (
    <PayoutDetailsCard
      key={`payout-${active.id}`}
      initial={record.payout}
      holder={record.agreement.status === "accepted" ? record.agreement.legalName : ""}
    />
  );
}

/** Language, look and sign out: choices about this device and session. */
async function PreferencesPanel() {
  const t = await getTranslations("Settings");
  const saved = await cookies();
  return (
    <>
      <SetCard i={0} title={t("language")} sub={t("languageSub")} action={<LanguageSetting />} />
      <AppearanceSetting
        i={1}
        initialTheme={themeFrom(saved.get(THEME_COOKIE)?.value)}
        initialPalette={paletteFrom(saved.get(PALETTE_COOKIE)?.value)}
      />
      <SetCard i={2} title={t("session")} sub={t("signOutBody")} action={<SignOutButton />} />
    </>
  );
}

/** The application's answers and the accepted agreement, when the record has them. */
async function partnerRecord() {
  const state = await loadOnboarding();
  const data = state.status === "ready" ? state.data : null;
  const application = data?.application;
  const answers =
    application?.status === "submitted" || application?.status === "approved" ? application.answers : null;
  const agreement = data?.agreement.status === "accepted" ? data.agreement : null;
  return { answers, agreement };
}

/** The partner account, the company as Melp knows it and the accepted agreement (ADR 0013), then Team. */
async function WorkspacePanel({ active }: Readonly<WorkspaceContext>) {
  const t = await getTranslations("Settings");
  const tRoles = await getTranslations("Roles");
  const tNav = await getTranslations("Nav");
  const showTeam = navFor(active.role, {
    teamPreviewEnabled: teamPreviewEnabled(process.env.TEAM_PREVIEW_ENABLED),
  }).includes("team");
  const { answers, agreement } = await partnerRecord();
  return (
    <>
      <SetCard i={0} title={t("workspace")} sub={t("workspaceSub")}>
        <dl className="grid gap-3.5 sm:grid-cols-2">
          <ReadOnlyField label={t("organization")}>{active.name}</ReadOnlyField>
          <ReadOnlyField label={t("role")}>{tRoles(active.role)}</ReadOnlyField>
        </dl>
      </SetCard>
      {answers && <CompanyDetailsCard i={1} answers={answers} />}
      {agreement && <AgreementCard i={2} agreement={agreement} />}
      {showTeam && (
        <SetCard
          i={3}
          title={tNav("team")}
          sub={t("manageTeamBody")}
          action={
            <Link href={HREF.team} className="m-btn">
              {t("manageTeam")}
              <ArrowUpRight size={15} className="rtl:-scale-x-100" aria-hidden="true" />
            </Link>
          }
        />
      )}
    </>
  );
}

/**
 * Profile, preferences (language, look, sign out) and workspace (the
 * account, company details and agreement). `?tab=` opens a tab. Onboarding
 * itself happens in the modal over the workspace; payout details have
 * their own tab, for admins and finance members (ADR 0013).
 */
export default async function SettingsPage({ searchParams }: Readonly<{ searchParams: Query }>) {
  const t = await getTranslations("Settings");
  const query = await searchParams;
  return (
    <WorkspaceShell current="settings">
      {(ctx) => {
        const tabs = settingsTabsFor(ctx.active.role);
        const panels: Record<SettingsTab, ReactNode> = {
          profile: <ProfilePanel {...ctx} />,
          preferences: <PreferencesPanel />,
          workspace: <WorkspacePanel {...ctx} />,
          payout: tabs.includes("payout") ? <PayoutPanel {...ctx} /> : null,
        };
        return (
          <>
            <PageHead title={t("title")} />
            <SettingsTabs tabs={tabs} initial={tabFrom(query.tab, tabs)} panels={panels} />
          </>
        );
      }}
    </WorkspaceShell>
  );
}
