import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { HomeOverview, type HomeOverviewProps } from "../../../../../components/home/home-overview";
import { homeSectionsOf } from "../../../../../component/home/home-sections";
import { WELCOMED_COOKIE } from "../../../../../component/home/welcome-cookie";
import { loadTeam } from "../../../../../component/team/team-source";
import { loadActions } from "../../../../../component/home/actions-source";
import { loadOnboarding } from "../../../../../component/onboarding/onboarding-source";
import { hasOnboarding, navFor } from "../../../../../components/shell/nav";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";
import { teamPreviewEnabled } from "../../../../../lib/feature-flags";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Home"))("title") };
}

/** Corbel-based partner Home: the Action Center from GET /actions; its figures wait for GET /home (draft contract home.ts). */
export default async function HomePage() {
  /*
   * Development only: a floating switch to the populated layout with sample
   * figures. The import sits behind the NODE_ENV check so production builds
   * leave the preview and its placeholder data out entirely.
   */
  const DevPreview =
    process.env.NODE_ENV === "production"
      ? null
      : (await import("../../../../../components/home/home-dev-preview")).HomeDevPreview;
  // The same source the Team page reads; the API decides who may see it.
  const teamState = await loadTeam();
  const welcomed = (await cookies()).has(WELCOMED_COOKIE);
  const onboarding = await loadOnboarding();
  const actions = await loadActions();
  return (
    <WorkspaceShell current="home">
      {({ account, active }) => {
        const pages = navFor(active.role, { teamPreviewEnabled: teamPreviewEnabled(process.env.TEAM_PREVIEW_ENABLED) });
        const sections = homeSectionsOf(pages);
        const props = {
          name: account.me.user.name,
          org: active.name,
          role: active.role,
          approval: account.me.user.approvalStatus,
          sections,
          pages,
          actions,
          // Onboarding shows here until it is done; its work is in Settings.
          onboarding: hasOnboarding(active.role) ? onboarding : null,
          // No GET /home until backend phase B-1: each dashboard widget says it is not connected.
          summary: null,
          welcomed,
          team: {
            state: teamState,
            me: {
              userId: account.me.user.id,
              name: account.me.user.name,
              email: account.me.user.email,
              role: active.role,
            },
          },
        } satisfies HomeOverviewProps;
        return DevPreview ? <DevPreview {...props} /> : <HomeOverview {...props} />;
      }}
    </WorkspaceShell>
  );
}
