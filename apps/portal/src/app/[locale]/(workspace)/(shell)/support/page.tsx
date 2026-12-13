import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SupportView, type SupportViewProps } from "../../../../../component/support/support-view";
import { PageHead } from "../../../../../components/corbel/shell/page-head";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Nav"))("support") };
}

/** Support (docs/PHASES.md, UI-11): case history, a new case whose draft survives a failed send, and a contact path. */
export default async function SupportPage() {
  const t = await getTranslations("Support");
  const tNav = await getTranslations("Nav");
  /*
   * Development only: a floating switch to sample cases and call failures.
   * The import sits behind the NODE_ENV check so production builds leave the
   * preview and its fixtures out entirely.
   */
  const DevPreview =
    process.env.NODE_ENV === "production"
      ? null
      : (await import("../../../../../component/support/support-dev-preview")).SupportDevPreview;
  return (
    <WorkspaceShell current="support">
      {({ active }) => {
        // No support source until backend phase B-11: the page says how to reach Melp meanwhile and shows no case.
        const props = { api: null } satisfies SupportViewProps;
        return (
          <>
            <PageHead title={tNav("support")} />
            <p className="m-muted -mt-3 mb-5 max-w-2xl text-[14px] sm:text-[15px]">
              {t("intro", { org: active.name })}
            </p>
            {/* keyed by account: switching accounts (router.refresh keeps client state) reads afresh, and drops any draft */}
            {DevPreview ? <DevPreview key={active.id} {...props} /> : <SupportView key={active.id} {...props} />}
          </>
        );
      }}
    </WorkspaceShell>
  );
}
