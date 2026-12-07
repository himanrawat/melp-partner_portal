import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTitle } from "../../../../../components/shell/page-title";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Home"))("title") };
}

/** Home for a partner: who and where they are, and the next step (no metrics before Phase 1). */
export default async function HomePage() {
  const t = await getTranslations("Home");
  const tRoles = await getTranslations("Roles");
  return (
    <WorkspaceShell current="home">
      {({ account, active }) => {
        const status = account.me.user.approvalStatus;
        return (
          <>
            <PageTitle title={t("welcome", { name: account.me.user.name })} />
            <div className="grid gap-4 md:grid-cols-2">
              <section className="m-pane grid content-start gap-2 p-7" aria-labelledby="home-next">
                <h2 id="home-next" className="text-[19px] font-bold tracking-[-0.02em]">
                  {t("nextTitle")}
                </h2>
                <p className="m-muted text-[15px]">{t("context", { org: active.name, role: tRoles(active.role) })}</p>
                <p className="m-muted text-[15px]">{t("nextBody")}</p>
              </section>
              <section className="m-pane grid content-start gap-2 p-7" aria-labelledby="home-account">
                <h2 id="home-account" className="text-[19px] font-bold tracking-[-0.02em]">
                  {t("accountTitle")}
                </h2>
                <p className="m-muted text-[15px]">{t(status)}</p>
              </section>
            </div>
          </>
        );
      }}
    </WorkspaceShell>
  );
}
