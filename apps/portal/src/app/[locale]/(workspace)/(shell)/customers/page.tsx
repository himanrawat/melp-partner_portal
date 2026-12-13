import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CustomersView, type CustomersViewProps } from "../../../../../component/customers/customers-view";
import { PageHead } from "../../../../../components/corbel/shell/page-head";
import { sectionTabs } from "../../../../../components/shell/nav";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Nav"))("customers") };
}

/** Customers (docs/PHASES.md, UI-5): a read-only list and detail for pilot resellers. */
export default async function CustomersPage() {
  const t = await getTranslations("Customers");
  const tNav = await getTranslations("Nav");
  /*
   * Development only: a floating switch to fictional pilot customers and read
   * failures. The import sits behind the NODE_ENV check so production builds
   * leave the preview and its fixtures out entirely.
   */
  const DevPreview =
    process.env.NODE_ENV === "production"
      ? null
      : (await import("../../../../../component/customers/customers-dev-preview")).CustomersDevPreview;
  return (
    <WorkspaceShell current="customers">
      {({ active }) => {
        // No customers source until backend phase B-5: the page explains the pilot and shows no customer data.
        const props = { state: { status: "ready", data: null } } satisfies CustomersViewProps;
        return (
          <>
            <PageHead
              title={tNav("customers")}
              {...sectionTabs(
                active.role,
                "customers",
                (id) => tNav(id),
                (section) => tNav("sectionLabel", { section }),
              )}
            />
            <p className="m-muted -mt-3 mb-5 max-w-2xl text-[14px] sm:text-[15px]">
              {t("intro", { org: active.name })}
            </p>
            {/* keyed by account: switching accounts (router.refresh keeps client state) starts empty, dropping cached records and reads on their way */}
            {DevPreview ? <DevPreview key={active.id} {...props} /> : <CustomersView key={active.id} {...props} />}
          </>
        );
      }}
    </WorkspaceShell>
  );
}
