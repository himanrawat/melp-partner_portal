"use client";

import { motion } from "motion/react";
import { ArrowUpRight, Check, Clock3, House, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { MeResponse } from "@melp/contracts";
import { ProgressRing } from "../../component/dashboard/progress-ring";
import { Link } from "../../i18n/navigation";
import { Land } from "../corbel/components/land";
import { ActionCenter, type ActionsState } from "./action-center/action-center";
import { EXPO } from "../corbel/lib/motion";
import { PAGE_ICON } from "../shell/icons";
import { HREF, type PageId, type PartnerRole } from "../shell/nav";

export type HomeSection = "deals" | "earnings" | "brand" | "team";
type Approval = MeResponse["user"]["approvalStatus"];

type Step = { id: string; title: string; body?: string; state: "done" | "waiting" | "blocked" | "later" };

const REVIEW_STATE: Readonly<Record<Approval, Step["state"]>> = {
  approved: "done",
  pending: "waiting",
  rejected: "blocked",
};

const STEP_STATUS = {
  done: "done",
  later: "phase1",
  waiting: null,
  blocked: null,
} as const satisfies Record<Step["state"], string | null>;

/**
 * Partner Home for an account with no business records yet. Laid out like the
 * Corbel template (setup checklist, dark context card, empty-state cards) but
 * every value is the signed-in account's own: no example figures
 * (PRODUCT.md principle 3: empty is a starting line).
 */
export type HomeOverviewProps = Readonly<{
  name: string;
  email: string;
  org: string;
  role: PartnerRole;
  approval: Approval;
  sections: readonly HomeSection[];
  /** Every page this member can open; Action Center items link to them. */
  pages: readonly PageId[];
  actions: ActionsState;
  onRetryActions?: () => void;
}>;

export function HomeOverview({ name, email, org, role, approval, sections, pages, actions, onRetryActions }: HomeOverviewProps) {
  const locale = useLocale();
  const t = useTranslations("Home");
  const tNav = useTranslations("Nav");
  const tRoles = useTranslations("Roles");
  const tPlanned = useTranslations("Planned");

  const steps: Step[] = [
    { id: "account", title: t("signedInStep"), state: "done" },
    { id: "workspace", title: t("workspaceStep"), state: "done" },
    { id: "review", title: t("reviewStep"), body: t(approval), state: REVIEW_STATE[approval] },
    { id: "deal", title: t("firstDealStep"), body: t("firstDealBody"), state: "later" },
  ];
  const done = steps.filter((s) => s.state === "done").length;

  return (
    <div className="flex flex-col gap-4 pb-8">
      <motion.header className="grid gap-3 pb-2 pt-2" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EXPO }}>
        <p className="m-faint text-xs font-bold uppercase tracking-[0.16em]">{t("eyebrow")}</p>
        <h1 className="max-w-4xl wrap-break-word text-[clamp(28px,3.6vw,48px)] font-semibold leading-[1.06] tracking-[-0.035em]">{t("welcome", { name })}</h1>
        <p className="m-muted max-w-2xl text-[14px] sm:text-[15px]">{t("context", { org, role: tRoles(role) })} {t(approval)}</p>
      </motion.header>

      <div className="@container">
        <div className="grid grid-cols-12 gap-4 max-sm:gap-3">
          {/* setup checklist: the page's centre of gravity */}
          <Land i={0} className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-7" label={t("setupTitle")}>
            <header className="mb-2 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold tracking-[-0.015em]">{t("setupTitle")}</h2>
                <p className="cb-faint text-[12.5px]">{t("setupProgress", { done, total: steps.length })}</p>
              </div>
              <ProgressRing share={done / steps.length} delay={0.4} locale={locale} />
            </header>
            <ol className="grid">
              {steps.map((s, i) => {
                const status = STEP_STATUS[s.state];
                return (
                  <motion.li
                    key={s.id}
                    className={`-mx-2 grid grid-cols-[auto_1fr_auto] items-start gap-x-3 rounded-2xl border-t border-(--cb-line) px-2 py-3.5 first:border-t-0 ${s.state === "waiting" || s.state === "blocked" ? "bg-(--cb-surface-2)" : ""}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, ease: EXPO, delay: 0.3 + i * 0.06 }}
                  >
                    <StepMark state={s.state} n={i + 1} />
                    <div className="min-w-0">
                      <h3 className={`text-[14px] font-semibold ${s.state === "done" ? "cb-muted" : ""}`}>{s.title}</h3>
                      {s.body && <p className="cb-muted mt-0.5 text-[12.5px] leading-relaxed">{s.body}</p>}
                    </div>
                    <span className={`mt-0.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${s.state === "later" ? "cb-well cb-faint" : "cb-faint"}`}>
                      {status && t(status)}
                    </span>
                  </motion.li>
                );
              })}
            </ol>
          </Land>

          {/* the account in hand: dark card, as the template's tier card */}
          <Land i={1} className="cb-ocean col-span-12 flex flex-col gap-4 p-5 sm:p-6 @[1100px]:col-span-5" label={t("workspaceLabel")}>
            <p className="cb-muted flex items-center gap-2 text-[12.5px] font-semibold"><House size={16} strokeWidth={1.6} aria-hidden="true" />{t("workspaceLabel")}</p>
            <h2 className="wrap-break-word text-[clamp(25px,3vw,38px)] font-semibold leading-tight tracking-[-0.03em]">{org}</h2>
            <dl className="grid gap-3 text-[13px]">
              <div className="flex items-baseline justify-between gap-3 border-t border-(--cb-line) pt-3"><dt className="cb-muted">{t("roleLabel")}</dt><dd className="font-semibold">{tRoles(role)}</dd></div>
              <div className="flex items-baseline justify-between gap-3 border-t border-(--cb-line) pt-3"><dt className="cb-muted">{t("signedInAs")}</dt><dd className="min-w-0 break-all text-end font-semibold" dir="auto">{email}</dd></div>
            </dl>
            <p className="cb-muted mt-auto border-t border-(--cb-line) pt-3 text-[12.5px] leading-relaxed">{t("nextBody")}</p>
          </Land>

          <ActionCenter i={2} state={actions} role={role} pages={pages} onRetry={onRetryActions} />
        </div>
      </div>

      {/* role-aware sections, each an explained empty state */}
      <section className="mt-3" aria-labelledby="home-sections">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div><h2 id="home-sections" className="text-[22px] font-semibold tracking-tight">{t("sectionsTitle")}</h2><p className="m-muted mt-1 text-sm">{t("sectionsBody")}</p></div>
          <span className="m-faint text-sm">{t("sectionCount", { count: sections.length })}</span>
        </div>
        <div className="grid gap-4 max-sm:gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {sections.map((id, i) => {
            const Icon = PAGE_ICON[id];
            return (
              <Land key={id} i={i + 3} as="div" className="cb-pane min-w-0" label={tNav(id)}>
                <Link href={HREF[id]} className="flex h-full flex-col rounded-[22px] p-5 max-sm:p-4">
                  <span className="cb-well grid h-10 w-10 place-items-center rounded-xl"><Icon size={19} strokeWidth={1.6} aria-hidden="true" /></span>
                  <h3 className="mt-4 text-[15px] font-semibold">{tNav(id)}</h3>
                  <p className="cb-muted mt-1.5 flex-1 text-[12.5px] leading-relaxed">{tPlanned(id)}</p>
                  <div className="cb-hatch mt-4 h-12 rounded-xl" aria-hidden="true" />
                  <span className="mt-4 inline-flex items-center gap-1 text-[12.5px] font-semibold underline decoration-(--cb-line-2) underline-offset-[3px]">
                    {t("openSection", { section: tNav(id) })}<ArrowUpRight size={14} className="rtl:-scale-x-100" aria-hidden="true" />
                  </span>
                </Link>
              </Land>
            );
          })}
        </div>
      </section>

      <Land i={sections.length + 3} className="cb-pane flex items-start gap-3 p-5 sm:p-6" label={t("activityTitle")}>
        <span className="cb-well flex h-10 w-10 flex-none items-center justify-center rounded-xl"><Clock3 size={19} strokeWidth={1.6} aria-hidden="true" /></span>
        <div><h2 className="text-[15px] font-semibold">{t("activityTitle")}</h2><p className="cb-muted mt-1 text-[13px] leading-relaxed">{t("activityBody")}</p></div>
      </Land>
    </div>
  );
}

function StepMark({ state, n }: Readonly<{ state: Step["state"]; n: number }>) {
  if (state === "done") return <span className="mt-0.5 grid h-7 w-7 place-items-center rounded-full bg-(--cb-pill) text-(--cb-on-pill)"><Check size={15} strokeWidth={2} aria-hidden="true" /></span>;
  if (state === "blocked") return <span className="mt-0.5 grid h-7 w-7 place-items-center rounded-full shadow-[inset_0_0_0_1.5px_var(--m-red-700)] text-(--m-red-700)"><X size={15} strokeWidth={2} aria-hidden="true" /></span>;
  if (state === "waiting") return <span className="mt-0.5 grid h-7 w-7 place-items-center rounded-full shadow-[inset_0_0_0_1.5px_var(--cb-line-2)]"><Clock3 size={14} strokeWidth={1.8} aria-hidden="true" /></span>;
  return <span className="cb-faint mt-0.5 grid h-7 w-7 place-items-center rounded-full text-[12px] font-semibold shadow-[inset_0_0_0_1.5px_var(--cb-line-2)]">{n}</span>;
}
