import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { QuotesView, type QuotesViewProps } from "../../../../../component/quotes/quotes-view";
import { PageHead } from "../../../../../components/corbel/shell/page-head";
import { sectionTabs } from "../../../../../components/shell/nav";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Nav"))("quotes") };
}

/** Quotes and orders (docs/PHASES.md, UI-6): manual quote requests, finance decision progress and manual order status. */
export default async function QuotesPage() {
  const t = await getTranslations("Quotes");
  const tNav = await getTranslations("Nav");
  /*
   * Development only: a floating switch to fictional pilot quotes and call
   * failures. The import sits behind the NODE_ENV check so production builds
   * leave the preview and its fixtures out entirely.
   */
  const DevPreview =
    process.env.NODE_ENV === "production"
      ? null
      : (await import("../../../../../component/quotes/quotes-dev-preview")).QuotesDevPreview;
  return (
    <WorkspaceShell current="quotes">
      {({ active }) => {
        // No quotes source until backend phase B-6: the page explains the manual request path and shows no quote.
        const props = { state: { status: "ready", data: null } } satisfies QuotesViewProps;
        return (
          <>
            <PageHead
              title={tNav("quotes")}
              {...sectionTabs(
                active.role,
                "quotes",
                (id) => tNav(id),
                (section) => tNav("sectionLabel", { section }),
              )}
            />
            <p className="m-muted -mt-3 mb-5 max-w-2xl text-[14px] sm:text-[15px]">
              {t("intro", { org: active.name })}
            </p>
            {/* keyed by account: switching accounts (router.refresh keeps client state) starts empty, dropping cached records and reads on their way */}
            {DevPreview ? <DevPreview key={active.id} {...props} /> : <QuotesView key={active.id} {...props} />}
          </>
        );
      }}
    </WorkspaceShell>
  );
}
