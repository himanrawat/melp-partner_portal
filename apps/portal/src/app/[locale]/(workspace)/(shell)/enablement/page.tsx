import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EnablementView, type EnablementViewProps } from "../../../../../component/enablement/enablement-view";
import { hasOnboarding } from "../../../../../components/shell/nav";
import { PageTitle } from "../../../../../components/shell/page-title";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Nav"))("enablement") };
}

/** Enablement and certification (docs/PHASES.md, UI-8): assigned courses, progress and certificates. */
export default async function EnablementPage() {
  const t = await getTranslations("Enablement");
  const tNav = await getTranslations("Nav");
  /*
   * Development only: a floating switch to sample courses and call failures.
   * The import sits behind the NODE_ENV check so production builds leave the
   * preview and its fixtures out entirely.
   */
  const DevPreview = process.env.NODE_ENV === "production" ? null : (await import("../../../../../component/enablement/enablement-dev-preview")).EnablementDevPreview;
  return (
    <WorkspaceShell current="enablement">
      {({ active }) => {
        // No enablement source until backend phase B-8: the page explains what will appear and shows no course.
        const props = { api: null, setupLink: hasOnboarding(active.role) } satisfies EnablementViewProps;
        return (
          <>
            <PageTitle title={tNav("enablement")} />
            <p className="m-muted -mt-3 mb-5 max-w-2xl text-[14px] sm:text-[15px]">{t("intro", { org: active.name })}</p>
            {/* keyed by account: switching accounts (router.refresh keeps client state) reads afresh */}
            {DevPreview ? <DevPreview key={active.id} {...props} /> : <EnablementView key={active.id} {...props} />}
          </>
        );
      }}
    </WorkspaceShell>
  );
}
