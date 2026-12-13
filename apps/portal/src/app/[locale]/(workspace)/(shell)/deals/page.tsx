import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { loadDeals } from "../../../../../component/deals/deals-source";
import { DealsView, type DealsViewProps } from "../../../../../component/deals/deals-view";
import { PageHead } from "../../../../../components/corbel/shell/page-head";
import { sectionTabs } from "../../../../../components/shell/nav";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Nav"))("deals") };
}

/** Deals and referrals (docs/PHASES.md UI-4, B-4): the list, registration and each record's detail. */
export default async function DealsPage() {
  const t = await getTranslations("Deals");
  const tNav = await getTranslations("Nav");
  /*
   * Development only: a floating switch to a fictional pipeline and failure
   * outcomes. The import sits behind the NODE_ENV check so production builds
   * leave the preview and its fixtures out entirely.
   */
  const DevPreview =
    process.env.NODE_ENV === "production"
      ? null
      : (await import("../../../../../component/deals/deals-dev-preview")).DealsDevPreview;
  // GET /deals (deals-source.ts): the list, no access for this role, or the error state.
  const state = await loadDeals();
  return (
    <WorkspaceShell current="deals">
      {({ active }) => {
        const props = { state } satisfies DealsViewProps;
        return (
          <>
            <PageHead
              title={tNav("deals")}
              {...sectionTabs(
                active.role,
                "deals",
                (id) => tNav(id),
                (section) => tNav("sectionLabel", { section }),
              )}
            />
            <p className="m-muted -mt-3 mb-5 max-w-2xl text-[14px] sm:text-[15px]">
              {t("intro", { org: active.name })}
            </p>
            {/* keyed by account: switching accounts (router.refresh keeps client state) starts empty, dropping cached records and reads on their way */}
            {DevPreview ? <DevPreview key={active.id} {...props} /> : <DealsView key={active.id} {...props} />}
          </>
        );
      }}
    </WorkspaceShell>
  );
}
