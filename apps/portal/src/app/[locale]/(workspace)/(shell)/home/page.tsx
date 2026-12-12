import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { HomeOverview, type HomeOverviewProps, type HomeSection } from "../../../../../components/home/home-overview";
import { WELCOMED_COOKIE } from "../../../../../component/home/welcome-cookie";
import { loadTeam } from "../../../../../component/team/team-source";
import { ONBOARDING_NOT_CONNECTED } from "../../../../../component/onboarding/onboarding-view";
import { hasOnboarding, navFor, type PageId } from "../../../../../components/shell/nav";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";
import { teamPreviewEnabled } from "../../../../../lib/feature-flags";

/** The nav pages Home shows a section for; listed here because home-overview is a client module. */
const HOME_SECTIONS: ReadonlySet<PageId> = new Set<HomeSection>(["deals", "earnings", "brand", "team"]);

function isHomeSection(id: PageId): id is HomeSection {
  return HOME_SECTIONS.has(id);
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Home"))("title") };
}

/** Corbel-based partner Home; its figures wait for GET /home (draft contract home.ts). */
export default async function HomePage() {
  /*
   * Development only: a floating switch to the populated layout with sample
   * figures. The import sits behind the NODE_ENV check so production builds
   * leave the preview and its placeholder data out entirely.
   */
  const DevPreview = process.env.NODE_ENV === "production" ? null : (await import("../../../../../components/home/home-dev-preview")).HomeDevPreview;
  // The same source the Team page reads; the API decides who may see it.
  const teamState = await loadTeam();
  const welcomed = (await cookies()).has(WELCOMED_COOKIE);
  return (
    <WorkspaceShell current="home">
      {({ account, active }) => {
        const pages = navFor(active.role, { teamPreviewEnabled: teamPreviewEnabled(process.env.TEAM_PREVIEW_ENABLED) });
        // Only pages Home has a section card for; any other nav page (pilot-only or newer) gets none.
        const sections = pages.filter(isHomeSection);
        const props = {
          name: account.me.user.name,
          org: active.name,
          role: active.role,
          approval: account.me.user.approvalStatus,
          sections,
          pages,
          // No actions source until backend phase B-1: an explained empty state.
          actions: { status: "ready", data: null },
          // Onboarding shows here until it is done; its work is in Settings.
          onboarding: hasOnboarding(active.role) ? ONBOARDING_NOT_CONNECTED : null,
          // No GET /home until backend phase B-1: each dashboard widget says it is not connected.
          summary: null,
          welcomed,
          team: {
            state: teamState,
            me: { userId: account.me.user.id, name: account.me.user.name, email: account.me.user.email, role: active.role },
          },
        } satisfies HomeOverviewProps;
        return DevPreview ? <DevPreview {...props} /> : <HomeOverview {...props} />;
      }}
    </WorkspaceShell>
  );
}
