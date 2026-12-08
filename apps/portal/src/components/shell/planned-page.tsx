import { getTranslations } from "next-intl/server";
import { PageTitle } from "./page-title";
import { WorkspaceShell } from "./workspace-shell";

type PlannedId = "deals" | "earnings" | "brand" | "team";

/** A page in the navigation that arrives in Phase 1: says so honestly, with no sample figures. */
export async function PlannedPage({ id }: { id: PlannedId }) {
  const t = await getTranslations("Planned");
  const tNav = await getTranslations("Nav");
  return (
    <WorkspaceShell current={id}>
      {() => (
        <>
          <PageTitle title={tNav(id)} />
          <section className="m-pane grid max-w-2xl gap-2 p-7">
            <p className="text-[15px] font-semibold">{t(id)}</p>
            <p className="m-muted">{t("body")}</p>
          </section>
        </>
      )}
    </WorkspaceShell>
  );
}
