import type { Metadata } from "next";
import { ArrowUpRight, Check, Clock3, House, Layers3 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "../../../../../i18n/navigation";
import { HREF, navFor } from "../../../../../components/shell/nav";
import { PAGE_ICON } from "../../../../../components/shell/icons";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";
import { teamPreviewEnabled } from "../../../../../lib/feature-flags";
import { Land } from "../../../../../components/corbel/components/land";

type SectionId = "deals" | "earnings" | "brand" | "team";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Home"))("title") };
}

/** Corbel-based account overview; business totals wait for real Phase 1 data. */
export default async function HomePage() {
  const t = await getTranslations("Home");
  const tNav = await getTranslations("Nav");
  const tRoles = await getTranslations("Roles");
  const tPlanned = await getTranslations("Planned");
  return (
    <WorkspaceShell current="home">
      {({ account, active }) => {
        const sections = navFor(active.role, { teamPreviewEnabled: teamPreviewEnabled(process.env.TEAM_PREVIEW_ENABLED) })
          .filter((id): id is SectionId => id !== "home" && id !== "settings");
        return (
          <div className="grid gap-5 pb-8">
            <header className="pt-3 lg:pt-5">
              <p className="m-faint mb-2 text-xs font-bold uppercase tracking-[0.16em]">{t("eyebrow")}</p>
              <h1 className="max-w-4xl text-[clamp(34px,4.8vw,64px)] font-bold leading-[1.02] tracking-[-0.045em]">{t("welcome", { name: account.me.user.name })}</h1>
              <p className="m-muted mt-4 max-w-2xl text-[15px] leading-relaxed sm:text-[17px]">{t("intro")}</p>
            </header>

            <div className="@container grid grid-cols-12 gap-4 max-sm:gap-3">
              <Land i={0} className="cb-ocean col-span-12 flex flex-col gap-4 p-5 sm:p-6 @[760px]:col-span-7" label={t("workspaceLabel")}>
                <p className="cb-muted flex items-center gap-2 text-[12.5px] font-semibold"><House size={16} aria-hidden="true" />{t("workspaceLabel")}</p>
                <h2 className="break-words text-[clamp(25px,3vw,38px)] font-semibold leading-tight tracking-[-0.03em]">{active.name}</h2>
                <p className="cb-muted text-[13.5px]">{t("roleLabel")}: {tRoles(active.role)}</p>
                <p className="cb-muted mt-auto border-t border-[var(--cb-line-2)] pt-4 text-[13px]">{t("signedInAs")} <strong className="break-all font-semibold" dir="auto">{account.me.user.email}</strong></p>
              </Land>

              <Land i={1} className="cb-pane col-span-12 grid content-between gap-5 p-5 sm:p-6 @[760px]:col-span-5" label={t("accountReadyTitle")}>
                <div>
                  <span className="cb-well flex h-10 w-10 items-center justify-center rounded-xl"><Layers3 size={20} aria-hidden="true" /></span>
                  <h2 className="mt-4 text-[20px] font-semibold tracking-[-0.025em]">{t("accountReadyTitle")}</h2>
                  <p className="cb-muted mt-2 text-[13.5px] leading-relaxed">{t("accountReadyBody")}</p>
                </div>
                <div className="grid gap-2 border-t border-[var(--cb-line)] pt-4 text-[12.5px]">
                  <p className="flex items-center gap-2"><Check size={15} className="text-[var(--m-green)]" aria-hidden="true" />{t("signedInStep")}</p>
                  <p className="flex items-center gap-2"><Check size={15} className="text-[var(--m-green)]" aria-hidden="true" />{t("workspaceStep")}</p>
                  <p className="flex items-center gap-2"><Clock3 size={15} className="cb-faint" aria-hidden="true" />{t("featuresStep")}</p>
                </div>
              </Land>
            </div>

            <section className="mt-3" aria-labelledby="home-sections">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                <div><h2 id="home-sections" className="text-[26px] font-bold tracking-[-0.03em]">{t("sectionsTitle")}</h2><p className="m-muted mt-1 text-sm">{t("sectionsBody")}</p></div>
                <span className="m-faint text-sm">{t("sectionCount", { count: sections.length })}</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {sections.map((id, index) => {
                  const Icon = PAGE_ICON[id];
                  const tone = (["sky", "mint", "lemon", "coral"] as const)[index] ?? "mint";
                  return <Land key={id} i={index + 2} as="div" className={`cb-tile cb-${tone} min-w-0`} label={tNav(id)}>
                    <Link href={HREF[id]} className="flex min-h-48 flex-col rounded-[22px] p-5">
                      <span className="cb-well flex h-10 w-10 items-center justify-center rounded-xl"><Icon size={19} aria-hidden="true" /></span>
                      <h3 className="mt-5 text-[17px] font-semibold tracking-[-0.02em]">{tNav(id)}</h3>
                      <p className="cb-muted mt-2 flex-1 text-[12.5px] leading-relaxed">{tPlanned(id)}</p>
                      <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[var(--cb-text)]">{t("inDevelopment")}<ArrowUpRight size={14} aria-hidden="true" /></span>
                    </Link>
                  </Land>;
                })}
              </div>
            </section>

            <Land i={6} className="cb-pane flex items-start gap-3 p-5 sm:p-6" label={t("activityTitle")}>
              <span className="cb-well flex h-10 w-10 flex-none items-center justify-center rounded-xl"><Clock3 size={19} aria-hidden="true" /></span>
              <div><h2 className="text-[16px] font-semibold">{t("activityTitle")}</h2><p className="cb-muted mt-1 text-[13px] leading-relaxed">{t("activityBody")}</p></div>
            </Land>
          </div>
        );
      }}
    </WorkspaceShell>
  );
}
