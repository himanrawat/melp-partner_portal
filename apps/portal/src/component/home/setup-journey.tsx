"use client";

import { motion } from "motion/react";
import { Check, ChevronRight, Clock3, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { Land } from "../../components/corbel/components/land";
import { EXPO } from "../../components/corbel/lib/motion";
import { PAGE_ICON } from "../../components/shell/icons";
import { HREF } from "../../components/shell/nav";
import { Link } from "../../i18n/navigation";

/*
 * A new partner's way in: the steps from joining to working with Melp, shown
 * as one journey. Home uses SetupCard (where things stand, and the one thing
 * to do next) and UnlocksCard (what opens after approval); Welcome is the
 * first-run screen shown once, before Home. Steps arrive already worded and
 * resolved (home-overview.tsx builds them from the onboarding record or the
 * account review), so these components only present them.
 */

/** done · current (this is the one to act on) · waiting (with Melp) · blocked (stopped by a decision) · upcoming */
export type StepState = "done" | "current" | "waiting" | "blocked" | "upcoming";

type Href = ComponentProps<typeof Link>["href"];

export type JourneyStep = Readonly<{
  id: string;
  title: string;
  /** What this step is, in a sentence. */
  body: string;
  state: StepState;
  /** Who does it: the partner or Melp. */
  owner: "you" | "melp";
  /** The way in, for the person who can act on it now. */
  action?: Readonly<{ href: Href; label: string }>;
  /** Shown instead of an action: why there is nothing to do here yet. */
  note?: string;
}>;

const DOT: Readonly<Record<StepState, string>> = {
  done: "bg-(--cb-pill) text-(--cb-on-pill)",
  current: "bg-(--cb-pill) text-(--cb-on-pill) shadow-[0_0_0_4px_var(--cb-well)]",
  waiting: "bg-(--step-bg,transparent) shadow-[inset_0_0_0_1.5px_var(--cb-line-2)]",
  blocked: "bg-(--step-bg,transparent) shadow-[inset_0_0_0_1.5px_var(--m-red-700)] text-(--m-red-700)",
  upcoming: "cb-faint bg-(--step-bg,transparent) shadow-[inset_0_0_0_1.5px_var(--cb-line-2)]",
};

function StepDot({ state, n }: Readonly<{ state: StepState; n: number }>) {
  let mark: ReactNode = n;
  if (state === "done") mark = <Check size={14} strokeWidth={2.2} aria-hidden="true" />;
  if (state === "waiting") mark = <Clock3 size={14} strokeWidth={1.9} aria-hidden="true" />;
  if (state === "blocked") mark = <X size={14} strokeWidth={2.2} aria-hidden="true" />;
  // Outlined dots take --step-bg (the card's surface on Home's track, so the joining line stops at the ring).
  return <span className={`relative z-1 grid h-8 w-8 flex-none place-items-center rounded-full text-[12.5px] font-semibold ${DOT[state]}`}>{mark}</span>;
}

/** The step in focus: the current one, else the first waiting or blocked, else the last. */
export function focusStep(steps: readonly JourneyStep[]): JourneyStep | undefined {
  return steps.find((s) => s.state === "current") ?? steps.find((s) => s.state === "waiting" || s.state === "blocked") ?? steps.at(-1);
}

/** The steps as a track: a row on wide screens, a column on narrow ones; state in words as well as marks. */
function Track({ steps, focus }: Readonly<{ steps: readonly JourneyStep[]; focus?: string }>) {
  const t = useTranslations("Home");
  return (
    <ol className="relative grid gap-y-3 [--step-bg:var(--cb-surface)] @[760px]:grid-flow-col @[760px]:auto-cols-fr">
      {steps.map((s, n) => (
        <motion.li
          key={s.id}
          aria-current={s.id === focus ? "step" : undefined}
          className="relative flex items-center gap-3 @[760px]:flex-col @[760px]:items-start @[760px]:gap-2.5"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EXPO, delay: 0.25 + n * 0.06 }}
        >
          {/* the line joining this step to the next */}
          {n < steps.length - 1 && (
            <span className="absolute start-4 top-8 h-[calc(100%-1rem)] w-px bg-(--cb-line-2) @[760px]:top-4 @[760px]:start-10 @[760px]:h-px @[760px]:w-[calc(100%-2rem)]" aria-hidden="true" />
          )}
          <StepDot state={s.state} n={n + 1} />
          <span className="grid min-w-0 gap-0.5">
            <span className={`text-[13.5px] font-semibold ${s.state === "done" ? "cb-muted" : ""}`}>{s.title}</span>
            <span className="cb-faint text-[12px]">{t(`stepState_${s.state}`)}</span>
          </span>
        </motion.li>
      ))}
    </ol>
  );
}

/**
 * Home's setup card for a partner who is joining: progress across the steps,
 * then the step in focus with its one action (or why there is none).
 */
export function SetupCard({ title, steps, i = 1, className = "" }: Readonly<{ title: string; steps: readonly JourneyStep[]; i?: number; className?: string }>) {
  const t = useTranslations("Home");
  const focus = focusStep(steps);
  const done = steps.filter((s) => s.state === "done").length;
  const position = focus ? steps.indexOf(focus) + 1 : 0;
  return (
    <Land i={i} className={`cb-pane col-span-12 p-6 max-sm:p-4 ${className}`} label={title}>
      <header className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[17px] font-semibold tracking-[-0.015em]">{title}</h2>
        <p className="cb-faint text-[12.5px]">{t("setupCount", { done, total: steps.length })}</p>
      </header>
      <Track steps={steps} focus={focus?.id} />
      {focus && (
        <section className="cb-well mt-6 grid gap-4 rounded-2xl p-5 max-sm:p-4 @[760px]:grid-cols-[minmax(0,1fr)_auto] @[760px]:items-center" aria-label={t("setupFocus")}>
          <div className="grid min-w-0 gap-1">
            <p className="cb-faint text-[12.5px]">{t("setupStep", { n: position, total: steps.length })} · {t(focus.owner === "you" ? "ownerYou" : "ownerMelp")}</p>
            <h3 className="text-[19px] font-semibold tracking-[-0.02em]">{focus.title}</h3>
            <p className="cb-muted max-w-[62ch] text-[13.5px] leading-relaxed">{focus.body}</p>
            {focus.note && <p className="cb-muted mt-1 text-[12.5px]">{focus.note}</p>}
          </div>
          {focus.action && (
            <Link href={focus.action.href} className="cb-btn cb-btn-ink justify-self-start @[760px]:justify-self-end">
              {focus.action.label}<ChevronRight size={15} className="rtl:-scale-x-100" aria-hidden="true" />
            </Link>
          )}
        </section>
      )}
    </Land>
  );
}

export type Unlock = "deals" | "earnings" | "brand" | "team";

/** What opens once the partner is approved: one quiet row, not a wall of placeholder tiles. */
export function UnlocksCard({ sections, i = 2 }: Readonly<{ sections: readonly Unlock[]; i?: number }>) {
  const t = useTranslations("Home");
  const tNav = useTranslations("Nav");
  const tPlanned = useTranslations("Planned");
  if (sections.length === 0) return null;
  return (
    <Land i={i} className="cb-pane col-span-12 p-5 max-sm:p-4" label={t("unlocksTitle")}>
      <header className="mb-3">
        <h2 className="text-[15px] font-semibold">{t("unlocksTitle")}</h2>
        <p className="cb-faint text-[12.5px]">{t("unlocksBody")}</p>
      </header>
      <ul className="grid gap-x-6 @[760px]:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]">
        {sections.map((id) => {
          const Icon = PAGE_ICON[id];
          return (
            <li key={id} className="flex items-start gap-3 border-t border-(--cb-line) py-3 @[760px]:border-t-0 @[760px]:py-1">
              <span className="cb-well grid h-9 w-9 flex-none place-items-center rounded-xl"><Icon size={17} strokeWidth={1.7} aria-hidden="true" /></span>
              <span className="grid min-w-0 gap-0.5">
                <Link href={HREF[id]} className="text-[13.5px] font-semibold underline decoration-transparent underline-offset-[3px] hover:decoration-current">{tNav(id)}</Link>
                <span className="cb-muted text-[12.5px] leading-relaxed">{tPlanned(id)}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </Land>
  );
}

/**
 * The first-run screen, shown once before Home: who the partner is joining
 * as, the whole path to working with Melp, and one way to start. "Look
 * around first" leaves it for Home; neither choice shows it again.
 */
export function Welcome({ name, lead, steps, finale, start, onDone }: Readonly<{
  name: string;
  lead: string;
  steps: readonly JourneyStep[];
  /** The last milestone: what the partner gets at the end of the path. */
  finale: Readonly<{ title: string; body: string }>;
  /** The first step's way in, when the reader can take it. */
  start?: Readonly<{ href: Href; label: string }>;
  onDone: () => void;
}>) {
  const t = useTranslations("Home");
  return (
    <div className="@container flex min-h-[calc(100dvh-12rem)] flex-col justify-center gap-6 pb-10">
      <motion.header className="grid max-w-3xl gap-3 pt-4" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EXPO }}>
        <h1 className="text-[clamp(32px,4.4vw,56px)] font-semibold leading-[1.02] tracking-[-0.035em]">{t("welcomeTitle", { name })}</h1>
        <p className="cb-muted max-w-[60ch] text-[15px] leading-relaxed">{lead}</p>
      </motion.header>

      <Land i={1} className="cb-ocean p-7 max-sm:p-5" label={t("welcomePath")}>
        <h2 className="sr-only">{t("welcomePath")}</h2>
        <ol className="grid gap-x-6 gap-y-5 @[900px]:grid-cols-[repeat(auto-fit,minmax(0,1fr))]">
          {steps.map((s, n) => (
            <motion.li key={s.id} className="grid content-start gap-2 border-t border-(--cb-line) pt-4 @max-[900px]:first:border-t-0 @max-[900px]:first:pt-0" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EXPO, delay: 0.35 + n * 0.08 }}>
              <span className="flex items-center gap-2.5">
                <StepDot state={s.state} n={n + 1} />
                <span className="cb-muted text-[12px] font-semibold">{t(s.owner === "you" ? "ownerYou" : "ownerMelp")}</span>
              </span>
              <h3 className="text-[15px] font-semibold">{s.title}</h3>
              <p className="cb-muted text-[13px] leading-relaxed">{s.body}</p>
            </motion.li>
          ))}
          <motion.li className="grid content-start gap-2 border-t border-(--cb-text) pt-4" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EXPO, delay: 0.35 + steps.length * 0.08 }}>
            <span className="grid h-8 w-8 place-items-center rounded-full bg-(--cb-text) text-(--cb-bg)"><Check size={15} strokeWidth={2.2} aria-hidden="true" /></span>
            <h3 className="text-[15px] font-semibold">{finale.title}</h3>
            <p className="cb-muted text-[13px] leading-relaxed">{finale.body}</p>
          </motion.li>
        </ol>
      </Land>

      <motion.div className="flex flex-wrap items-center gap-3" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EXPO, delay: 0.8 }}>
        {start && (
          <Link href={start.href} onClick={onDone} className="cb-btn cb-btn-ink max-sm:flex-1">
            {start.label}<ChevronRight size={15} className="rtl:-scale-x-100" aria-hidden="true" />
          </Link>
        )}
        <button type="button" onClick={onDone} className={`cb-btn max-sm:flex-1 ${start ? "" : "cb-btn-ink"}`}>{t(start ? "welcomeLater" : "welcomeContinue")}</button>
      </motion.div>
    </div>
  );
}
