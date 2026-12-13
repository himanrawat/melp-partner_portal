"use client";

import { motion } from "motion/react";
import { Check, ChevronRight, Clock3, Flag, X } from "lucide-react";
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
  return (
    <span
      className={`relative z-1 grid h-8 w-8 flex-none place-items-center rounded-full text-[12.5px] font-semibold ${DOT[state]}`}
    >
      {mark}
    </span>
  );
}

/** The step in focus: the current one, else the first waiting or blocked, else the last. */
export function focusStep(steps: readonly JourneyStep[]): JourneyStep | undefined {
  return (
    steps.find((s) => s.state === "current") ??
    steps.find((s) => s.state === "waiting" || s.state === "blocked") ??
    steps.at(-1)
  );
}

/** The steps as a track: a row on wide screens, a column on narrow ones; state in words as well as marks. */
function Track({ steps, focus }: Readonly<{ steps: readonly JourneyStep[]; focus?: string }>) {
  const t = useTranslations("Home");
  return (
    <ol className="relative grid gap-y-3 [--step-bg:var(--cb-surface)] @[760px]:auto-cols-fr @[760px]:grid-flow-col">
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
            <span
              className="absolute inset-s-4 top-8 h-[calc(100%-1rem)] w-px bg-(--cb-line-2) @[760px]:inset-s-10 @[760px]:top-4 @[760px]:h-px @[760px]:w-[calc(100%-2rem)]"
              aria-hidden="true"
            />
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
export function SetupCard({
  title,
  steps,
  i = 1,
  className = "",
}: Readonly<{ title: string; steps: readonly JourneyStep[]; i?: number; className?: string }>) {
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
        <section
          className="cb-well mt-6 grid gap-4 rounded-2xl p-5 max-sm:p-4 @[760px]:grid-cols-[minmax(0,1fr)_auto] @[760px]:items-center"
          aria-label={t("setupFocus")}
        >
          <div className="grid min-w-0 gap-1">
            <p className="cb-faint text-[12.5px]">
              {t("setupStep", { n: position, total: steps.length })} ·{" "}
              {t(focus.owner === "you" ? "ownerYou" : "ownerMelp")}
            </p>
            <h3 className="text-[19px] font-semibold tracking-[-0.02em]">{focus.title}</h3>
            <p className="cb-muted max-w-[62ch] text-[13.5px] leading-relaxed">{focus.body}</p>
            {focus.note && <p className="cb-muted mt-1 text-[12.5px]">{focus.note}</p>}
          </div>
          {focus.action && (
            <Link href={focus.action.href} className="cb-btn cb-btn-ink justify-self-start @[760px]:justify-self-end">
              {focus.action.label}
              <ChevronRight size={15} className="rtl:-scale-x-100" aria-hidden="true" />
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
            <li
              key={id}
              className="flex items-start gap-3 border-t border-(--cb-line) py-3 @[760px]:border-t-0 @[760px]:py-1"
            >
              <span className="cb-well grid h-9 w-9 flex-none place-items-center rounded-xl">
                <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
              </span>
              <span className="grid min-w-0 gap-0.5">
                <Link
                  href={HREF[id]}
                  className="text-[13.5px] font-semibold underline decoration-transparent underline-offset-[3px] hover:decoration-current"
                >
                  {tNav(id)}
                </Link>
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
 * The first-run screen, shown once before Home. Two halves: on the start
 * side, who the partner is and the one step in focus with its way in (or, when
 * Melp has the move, that nothing is needed from them); beside it, the whole
 * path as a timeline with progress, ending at the milestone it leads to.
 * Either button leaves for Home and the screen is not shown again.
 */
export function Welcome({
  name,
  lead,
  steps,
  finale,
  onDone,
}: Readonly<{
  name: string;
  lead: string;
  steps: readonly JourneyStep[];
  /** The last milestone: what the partner gets at the end of the path. */
  finale: Readonly<{ title: string; body: string }>;
  onDone: () => void;
}>) {
  const t = useTranslations("Home");
  const focus = focusStep(steps);
  const start = focus?.action;
  return (
    <div className="@container flex min-h-[calc(100dvh-12rem)] flex-col justify-center pb-10">
      <div className="grid items-start gap-8 @[960px]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] @[960px]:gap-12">
        <div className="grid gap-7 @[960px]:sticky @[960px]:top-8">
          <motion.header
            className="grid gap-3 pt-4"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EXPO }}
          >
            <h1 className="text-[clamp(32px,4.4vw,52px)] leading-[1.04] font-semibold tracking-[-0.035em]">
              {t("welcomeTitle", { name })}
            </h1>
            <p className="cb-muted max-w-[52ch] text-[15px] leading-relaxed">{lead}</p>
          </motion.header>

          {focus && <NextUp step={focus} position={steps.indexOf(focus) + 1} total={steps.length} />}

          <motion.div
            className="flex flex-wrap items-center gap-3"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EXPO, delay: 0.5 }}
          >
            {start && (
              <Link href={start.href} onClick={onDone} className="cb-btn cb-btn-ink max-sm:flex-1">
                {start.label}
                <ChevronRight size={15} className="rtl:-scale-x-100" aria-hidden="true" />
              </Link>
            )}
            <button
              type="button"
              onClick={onDone}
              className={start ? "cb-btn max-sm:flex-1" : "cb-btn cb-btn-ink max-sm:flex-1"}
            >
              {t(start ? "welcomeLater" : "welcomeContinue")}
            </button>
          </motion.div>
        </div>

        <Path steps={steps} focus={focus?.id} finale={finale} />
      </div>
    </div>
  );
}

/** The step in focus on the welcome screen: what it is, who does it, and why there is nothing to do when Melp has it. */
function NextUp({ step, position, total }: Readonly<{ step: JourneyStep; position: number; total: number }>) {
  const t = useTranslations("Home");
  return (
    <motion.section
      className="cb-well grid gap-1.5 rounded-2xl p-5"
      aria-label={t("setupFocus")}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: EXPO, delay: 0.25 }}
    >
      <p className="cb-faint text-[12.5px]">
        {t("setupStep", { n: position, total })} · {t(step.owner === "you" ? "ownerYou" : "ownerMelp")}
      </p>
      <h2 className="text-[20px] font-semibold tracking-[-0.02em]">{step.title}</h2>
      <p className="cb-muted text-[13.5px] leading-relaxed">{step.body}</p>
      {step.note && (
        <p className="mt-1 flex items-start gap-2 text-[13px]">
          <Clock3 size={15} strokeWidth={1.8} className="mt-0.5 flex-none" aria-hidden="true" />
          {step.note}
        </p>
      )}
    </motion.section>
  );
}

/** A step's state in words, with who does it while that still matters (not once it is done). */
function useStepLabel() {
  const t = useTranslations("Home");
  return (s: JourneyStep) => {
    const state = t(`stepState_${s.state}`);
    if (s.state === "done") return state;
    return `${state} · ${t(s.owner === "you" ? "ownerYou" : "ownerMelp")}`;
  };
}

/** The whole path as a timeline: progress first, each step with its state in words, then the milestone it leads to. */
function Path({
  steps,
  focus,
  finale,
}: Readonly<{ steps: readonly JourneyStep[]; focus?: string; finale: Readonly<{ title: string; body: string }> }>) {
  const t = useTranslations("Home");
  const stepLabel = useStepLabel();
  const done = steps.filter((s) => s.state === "done").length;
  return (
    <Land i={1} className="cb-pane p-6 max-sm:p-4" label={t("welcomePath")}>
      <header className="mb-5 grid gap-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="text-[15px] font-semibold">{t("welcomePath")}</h2>
          <p className="cb-faint text-[12.5px]">{t("setupCount", { done, total: steps.length })}</p>
        </div>
        {/* the count above carries the same value in words */}
        <span className="h-1 overflow-hidden rounded-full bg-(--cb-line)" aria-hidden="true">
          <span
            className="block h-full rounded-full bg-(--cb-text) transition-[width] duration-700"
            style={{ width: `${(done / steps.length) * 100}%` }}
          />
        </span>
      </header>
      <ol className="grid [--step-bg:var(--cb-surface)]">
        {steps.map((s, n) => (
          <motion.li
            key={s.id}
            aria-current={s.id === focus ? "step" : undefined}
            className="relative grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 pb-5"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EXPO, delay: 0.3 + n * 0.06 }}
          >
            {/* the line down to the next step */}
            <span className="absolute inset-s-4 top-8 bottom-0 w-px bg-(--cb-line-2)" aria-hidden="true" />
            <StepDot state={s.state} n={n + 1} />
            <div className="grid min-w-0 gap-0.5 pt-1">
              <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span
                  className={s.state === "done" ? "cb-muted text-[14px] font-semibold" : "text-[14px] font-semibold"}
                >
                  {s.title}
                </span>
                <span className="cb-faint text-[12px]">{stepLabel(s)}</span>
              </p>
              {/* the step in focus is described beside the path already */}
              {s.id !== focus && <p className="cb-muted text-[13px] leading-relaxed">{s.body}</p>}
            </div>
          </motion.li>
        ))}
        <motion.li
          className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EXPO, delay: 0.3 + steps.length * 0.06 }}
        >
          <span className="grid h-8 w-8 place-items-center rounded-full bg-(--cb-surface) shadow-[inset_0_0_0_1.5px_var(--cb-text)]">
            <Flag size={14} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="grid min-w-0 gap-0.5 pt-1">
            <p className="text-[14px] font-semibold">{finale.title}</p>
            <p className="cb-muted text-[13px] leading-relaxed">{finale.body}</p>
          </div>
        </motion.li>
      </ol>
    </Land>
  );
}
