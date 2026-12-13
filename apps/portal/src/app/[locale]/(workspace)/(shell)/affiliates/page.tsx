import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AffiliatesView, type AffiliatesViewProps } from "../../../../../component/affiliates/affiliates-view";
import { PageHead } from "../../../../../components/corbel/shell/page-head";
import { sectionTabs } from "../../../../../components/shell/nav";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Nav"))("affiliates") };
}

/** Affiliate links (docs/PHASES.md, UI-10): eligibility, link creation and copy, and performance counts. */
export default async function AffiliatesPage() {
  const t = await getTranslations("Affiliates");
  const tNav = await getTranslations("Nav");
  /*
   * Development only: a floating switch to sample links and call failures.
   * The import sits behind the NODE_ENV check so production builds leave the
   * preview and its fixtures out entirely.
   */
  const DevPreview =
    process.env.NODE_ENV === "production"
      ? null
      : (await import("../../../../../component/affiliates/affiliates-dev-preview")).AffiliatesDevPreview;
  return (
    <WorkspaceShell current="affiliates">
      {({ active }) => {
        // No affiliate source until backend phase B-10: the page explains how links work and shows none.
        const props = { api: null } satisfies AffiliatesViewProps;
        return (
          <>
            <PageHead
              title={tNav("affiliates")}
              {...sectionTabs(
                active.role,
                "affiliates",
                (id) => tNav(id),
                (section) => tNav("sectionLabel", { section }),
              )}
            />
            <p className="m-muted -mt-3 mb-5 max-w-2xl text-[14px] sm:text-[15px]">
              {t("intro", { org: active.name })}
            </p>
            {/* keyed by account: switching accounts (router.refresh keeps client state) reads afresh */}
            {DevPreview ? <DevPreview key={active.id} {...props} /> : <AffiliatesView key={active.id} {...props} />}
          </>
        );
      }}
    </WorkspaceShell>
  );
}
