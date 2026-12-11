import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { HomeOverview, type HomeOverviewProps, type HomeSection } from "../../../../../components/home/home-overview";
import { navFor } from "../../../../../components/shell/nav";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";
import { teamPreviewEnabled } from "../../../../../lib/feature-flags";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Home"))("title") };
}

/** Corbel-based partner Home; business figures wait for real Phase 1 data. */
export default async function HomePage() {
  /*
   * Development only: a floating switch to the populated layout with sample
   * figures. The import sits behind the NODE_ENV check so production builds
   * leave the preview and its placeholder data out entirely.
   */
  const DevPreview = process.env.NODE_ENV === "production" ? null : (await import("../../../../../components/home/home-dev-preview")).HomeDevPreview;
  return (
    <WorkspaceShell current="home">
      {({ account, active }) => {
        const pages = navFor(active.role, { teamPreviewEnabled: teamPreviewEnabled(process.env.TEAM_PREVIEW_ENABLED) });
        // Onboarding has its own setup checklist on Home, and Customers is a pilot-only page, so neither gets a section card.
        const sections = pages.filter((id): id is HomeSection => id !== "home" && id !== "settings" && id !== "onboarding" && id !== "customers" && id !== "quotes");
        const props = {
          name: account.me.user.name,
          email: account.me.user.email,
          org: active.name,
          role: active.role,
          approval: account.me.user.approvalStatus,
          sections,
          pages,
          // No actions source until backend phase B-1: an explained empty state.
          actions: { status: "ready", data: null },
        } satisfies HomeOverviewProps;
        return DevPreview ? <DevPreview {...props} /> : <HomeOverview {...props} />;
      }}
    </WorkspaceShell>
  );
}
