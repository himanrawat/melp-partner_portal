import type { Metadata } from "next";
import { ArrowUpRight, Check, Clock3, House, Layers3 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "../../../../../i18n/navigation";
import { HREF, navFor } from "../../../../../components/shell/nav";
import { PAGE_ICON } from "../../../../../components/shell/icons";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";
import { teamPreviewEnabled } from "../../../../../lib/feature-flags";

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

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(280px,1fr)]">
              <section className="relative isolate overflow-hidden rounded-[28px] bg-[var(--m-ink)] p-6 text-white shadow-[0_24px_42px_-32px_rgba(34,32,32,.65)] sm:p-8" aria-labelledby="home-workspace">
                <div className="absolute -end-16 -top-24 -z-10 h-72 w-72 rounded-full border border-white/10" aria-hidden="true" />
                <div className="absolute -end-3 -top-11 -z-10 h-52 w-52 rounded-full border border-white/10" aria-hidden="true" />
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em] text-white/70"><House size={15} aria-hidden="true" />{t("workspaceLabel")}</p>
                <h2 id="home-workspace" className="mt-7 max-w-[23ch] text-[clamp(27px,3vw,40px)] font-bold leading-tight tracking-[-0.035em]">{active.name}</h2>
                <p className="mt-2 text-[15px] text-white/75">{t("roleLabel")}: {tRoles(active.role)}</p>
                <p className="mt-10 flex flex-wrap gap-2 border-t border-white/20 pt-5 text-sm text-white/80">{t("signedInAs")} <strong className="break-all font-semibold text-white" dir="auto">{account.me.user.email}</strong></p>
              </section>

              <section className="m-pane grid content-between gap-6 p-6 sm:p-8" aria-labelledby="home-ready">
                <div>
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--m-well)]"><Layers3 size={21} aria-hidden="true" /></span>
                  <h2 id="home-ready" className="mt-5 text-[22px] font-bold tracking-[-0.025em]">{t("accountReadyTitle")}</h2>
                  <p className="m-muted mt-2 text-[15px] leading-relaxed">{t("accountReadyBody")}</p>
                </div>
                <div className="grid gap-3 border-t border-[var(--m-line)] pt-5 text-sm">
                  <p className="flex items-center gap-3"><Check size={17} className="text-[var(--m-green)]" aria-hidden="true" />{t("signedInStep")}</p>
                  <p className="flex items-center gap-3"><Check size={17} className="text-[var(--m-green)]" aria-hidden="true" />{t("workspaceStep")}</p>
                  <p className="flex items-center gap-3"><Clock3 size={17} className="m-faint" aria-hidden="true" />{t("featuresStep")}</p>
                </div>
              </section>
            </div>

            <section className="mt-3" aria-labelledby="home-sections">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                <div><h2 id="home-sections" className="text-[26px] font-bold tracking-[-0.03em]">{t("sectionsTitle")}</h2><p className="m-muted mt-1 text-sm">{t("sectionsBody")}</p></div>
                <span className="m-faint text-sm">{t("sectionCount", { count: sections.length })}</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {sections.map((id) => {
                  const Icon = PAGE_ICON[id];
                  return <Link key={id} href={HREF[id]} className="m-pane group flex min-h-52 flex-col p-6 transition-transform duration-200 hover:-translate-y-1">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--m-well)]"><Icon size={20} aria-hidden="true" /></span>
                    <h3 className="mt-6 text-[18px] font-bold tracking-[-0.02em]">{tNav(id)}</h3>
                    <p className="m-muted mt-2 flex-1 text-[13px] leading-relaxed">{tPlanned(id)}</p>
                    <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[var(--m-faint)]">{t("inDevelopment")}<ArrowUpRight size={14} aria-hidden="true" /></span>
                  </Link>;
                })}
              </div>
            </section>

            <section className="m-pane flex items-start gap-4 p-6 sm:p-7" aria-labelledby="home-activity">
              <span className="flex h-10 w-10 flex-none items-center justify-center rounded-2xl bg-[var(--m-well)]"><Clock3 size={19} aria-hidden="true" /></span>
              <div><h2 id="home-activity" className="text-[17px] font-bold">{t("activityTitle")}</h2><p className="m-muted mt-1 text-sm leading-relaxed">{t("activityBody")}</p></div>
            </section>
          </div>
        );
      }}
    </WorkspaceShell>
  );
}
