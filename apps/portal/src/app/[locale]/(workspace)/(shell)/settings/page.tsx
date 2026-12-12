import type { ReactNode } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowUpRight } from "lucide-react";
import { Link } from "../../../../../i18n/navigation";
import { ONBOARDING_NOT_CONNECTED, OnboardingView, type OnboardingViewProps } from "../../../../../component/onboarding/onboarding-view";
import { STAGE_IDS, type StageId } from "../../../../../component/onboarding/stages";
import { AppearanceSetting } from "../../../../../component/settings/appearance-setting";
import { LanguageSetting } from "../../../../../component/settings/language-setting";
import { ReadOnlyField } from "../../../../../component/settings/read-only-field";
import { SettingsTabs } from "../../../../../component/settings/settings-tabs";
import { SetCard } from "../../../../../components/corbel/settings/form-controls";
import { HREF, navFor, settingsTabsFor, type SettingsTab } from "../../../../../components/shell/nav";
import { PageTitle } from "../../../../../components/shell/page-title";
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

function stepFrom(value: unknown): StageId | undefined {
  return STAGE_IDS.find((id) => id === value);
}

async function ProfilePanel({ account, active }: WorkspaceContext) {
  const t = await getTranslations("Settings");
  const tRoles = await getTranslations("Roles");
  const locale = await getLocale();
  const { user } = account.me;
  return (
    <>
      <SetCard i={0} title={t("profile")} sub={t("profileSub")}>
        <div className="flex items-center gap-3.5">
          <span className="m-av h-14 w-14 text-[15px]" aria-hidden="true">{initialsOf(user.name, locale) || "?"}</span>
          <span className="grid min-w-0">
            <b className="truncate text-[16px] font-semibold">{user.name}</b>
            <small className="cb-faint truncate text-[12.5px]">{tRoles(active.role)} · {active.name}</small>
          </span>
        </div>
        <dl className="grid gap-3.5 sm:grid-cols-2">
          <ReadOnlyField label={t("name")}>{user.name}</ReadOnlyField>
          <ReadOnlyField label={t("email")} ltr>{user.email}</ReadOnlyField>
          <ReadOnlyField label={t("status")}>{t(STATUS_KEY[user.approvalStatus])}</ReadOnlyField>
        </dl>
        <p className="cb-faint text-[12px]">{t("profileHint")}</p>
      </SetCard>
    </>
  );
}

/** Language, look and sign out: choices about this device and session. */
async function PreferencesPanel() {
  const t = await getTranslations("Settings");
  const saved = await cookies();
  return (
    <>
      <SetCard i={0} title={t("language")} sub={t("languageSub")} action={<LanguageSetting />} />
      <AppearanceSetting i={1} initialTheme={themeFrom(saved.get(THEME_COOKIE)?.value)} initialPalette={paletteFrom(saved.get(PALETTE_COOKIE)?.value)} />
      <SetCard i={2} title={t("session")} sub={t("signOutBody")} action={<SignOutButton />} />
    </>
  );
}

async function WorkspacePanel({ active }: WorkspaceContext) {
  const t = await getTranslations("Settings");
  const tRoles = await getTranslations("Roles");
  const tNav = await getTranslations("Nav");
  const showTeam = navFor(active.role, { teamPreviewEnabled: teamPreviewEnabled(process.env.TEAM_PREVIEW_ENABLED) }).includes("team");
  return (
    <>
      <SetCard i={0} title={t("workspace")} sub={t("workspaceSub")}>
        <dl className="grid gap-3.5 sm:grid-cols-2">
          <ReadOnlyField label={t("organization")}>{active.name}</ReadOnlyField>
          <ReadOnlyField label={t("role")}>{tRoles(active.role)}</ReadOnlyField>
        </dl>
      </SetCard>
      {showTeam && (
        <SetCard
          i={1}
          title={tNav("team")}
          sub={t("manageTeamBody")}
          action={
            <Link href={HREF.team} className="m-btn">
              {t("manageTeam")}<ArrowUpRight size={15} className="rtl:-scale-x-100" aria-hidden="true" />
            </Link>
          }
        />
      )}
    </>
  );
}

async function SetupPanel({ account, active, step }: WorkspaceContext & Readonly<{ step: StageId | undefined }>) {
  /*
   * Development only: a floating switch to every onboarding state with
   * fictional sample records. The import sits behind the NODE_ENV check so
   * production builds leave the preview and its fixtures out entirely.
   */
  const DevPreview = process.env.NODE_ENV === "production" ? null : (await import("../../../../../component/onboarding/onboarding-dev-preview")).OnboardingDevPreview;
  const props = {
    role: active.role,
    email: account.me.user.email,
    initialStep: step,
    state: ONBOARDING_NOT_CONNECTED,
  } satisfies OnboardingViewProps;
  return DevPreview ? <DevPreview {...props} /> : <OnboardingView {...props} />;
}

/**
 * Profile, preferences (language, look, sign out), workspace and, for roles that onboard, partner setup (onboarding,
 * docs/PHASES.md UI-2). `?tab=` opens a tab and `?step=` an onboarding step,
 * as Home's setup links do.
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
          setup: tabs.includes("setup") ? <SetupPanel {...ctx} step={stepFrom(query.step)} /> : null,
        };
        return (
          <>
            <PageTitle title={t("title")} />
            <SettingsTabs tabs={tabs} initial={tabFrom(query.tab, tabs)} panels={panels} />
          </>
        );
      }}
    </WorkspaceShell>
  );
}
