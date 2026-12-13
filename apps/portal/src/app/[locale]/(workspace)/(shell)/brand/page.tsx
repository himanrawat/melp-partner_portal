import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BrandView, type BrandViewProps } from "../../../../../component/brand/brand-view";
import { PageHead } from "../../../../../components/corbel/shell/page-head";
import { sectionTabs } from "../../../../../components/shell/nav";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Nav"))("brand") };
}

/** Marketing kit and brand requests (docs/PHASES.md, UI-9): approved assets, requests with intended use, decisions and stop-use deadlines. */
export default async function BrandPage() {
  const t = await getTranslations("Brand");
  const tNav = await getTranslations("Nav");
  /*
   * Development only: a floating switch to a sample kit and call failures.
   * The import sits behind the NODE_ENV check so production builds leave the
   * preview and its fixtures out entirely.
   */
  const DevPreview =
    process.env.NODE_ENV === "production"
      ? null
      : (await import("../../../../../component/brand/brand-dev-preview")).BrandDevPreview;
  return (
    <WorkspaceShell current="brand">
      {({ active }) => {
        // No brand source until backend phase B-9: the page explains the request flow and shows no asset.
        const props = { api: null } satisfies BrandViewProps;
        return (
          <>
            <PageHead
              title={tNav("brand")}
              {...sectionTabs(
                active.role,
                "brand",
                (id) => tNav(id),
                (section) => tNav("sectionLabel", { section }),
              )}
            />
            <p className="m-muted -mt-3 mb-5 max-w-2xl text-[14px] sm:text-[15px]">
              {t("intro", { org: active.name })}
            </p>
            {/* keyed by account: switching accounts (router.refresh keeps client state) reads afresh */}
            {DevPreview ? <DevPreview key={active.id} {...props} /> : <BrandView key={active.id} {...props} />}
          </>
        );
      }}
    </WorkspaceShell>
  );
}
