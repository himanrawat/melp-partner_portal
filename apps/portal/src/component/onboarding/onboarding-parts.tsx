"use client";

import type { ReactNode } from "react";
import { Check, CircleAlert, Clock3, Lock, Minus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Land } from "../../components/corbel/components/land";
import type { FailureKey } from "./onboarding-api";
import type { StageId, StageStatus } from "./stages";

export const stageAnchor = (id: StageId) => `stage-${id}`;
const stageHeading = (id: StageId) => `${stageAnchor(id)}-title`;

/**
 * Moves focus to a gate's heading after a change replaces the control that
 * had focus, so keyboard and screen-reader users are told where they are.
 */
export function focusStageHeading(id: StageId) {
  requestAnimationFrame(() => document.getElementById(stageHeading(id))?.focus());
}

/** One onboarding gate's card: heading, status and body. */
export function StagePanel({ id, i, status, children }: Readonly<{ id: StageId; i: number; status: StageStatus; children: ReactNode }>) {
  const t = useTranslations("Onboarding");
  const heading = stageHeading(id);
  return (
    <Land i={i} id={stageAnchor(id)} className="cb-pane scroll-mt-24 p-5 sm:p-6" aria-labelledby={heading}>
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {/* tabIndex -1: focus is moved here programmatically after a change (focusStageHeading); it is not a tab stop */}
        <h2 id={heading} tabIndex={-1} className="text-[17px] font-semibold tracking-[-0.015em]">{t(`stage_${id}`)}</h2>
        <StatusBadge status={status} />
      </header>
      {children}
    </Land>
  );
}

/** Status in words, with an icon for shape; never colour alone. */
export function StatusBadge({ status }: Readonly<{ status: StageStatus }>) {
  const t = useTranslations("Onboarding");
  const tone = status === "action" ? "bg-(--cb-pill) text-(--cb-on-pill)" : "cb-well cb-muted";
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${tone}`}>
      {t(`status_${status}`)}
    </span>
  );
}

const MARK_ICON = { done: Check, waiting: Clock3, blocked: X, locked: Lock, unknown: Minus } as const;

/** The round marker of a gate in the tracker; `action` shows the step number. */
export function StageMark({ status, n }: Readonly<{ status: StageStatus; n: number }>) {
  if (status === "action") {
    return <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-(--cb-pill) text-[12px] font-semibold text-(--cb-on-pill)">{n}</span>;
  }
  const Icon = MARK_ICON[status];
  const ring = status === "blocked" ? "shadow-[inset_0_0_0_1.5px_var(--m-red-700)] text-(--m-red-700)" : "shadow-[inset_0_0_0_1.5px_var(--cb-line-2)]";
  const fill = status === "done" ? "bg-(--cb-pill) text-(--cb-on-pill) shadow-none" : ring;
  return (
    <span className={`grid h-7 w-7 flex-none place-items-center rounded-full ${fill}`}>
      <Icon size={14} strokeWidth={2} aria-hidden="true" />
    </span>
  );
}

/** A failed change: says why, and that what was entered is still here. */
export function Problem({ id, failure }: Readonly<{ id: string; failure: FailureKey }>) {
  const t = useTranslations("Onboarding");
  return (
    <p role="alert" id={id} className="m-alert text-[13px]" data-tone="error">
      <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
      <span>{t(failure)} {t("keptProgress")}</span>
    </p>
  );
}

/** A labelled fact row, e.g. "Signed by · A. Partner". */
export function Fact({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-t border-(--cb-line) py-2.5 text-[13px] first:border-t-0">
      <dt className="cb-muted">{label}</dt>
      <dd className="min-w-0 font-semibold">{children}</dd>
    </div>
  );
}

/** A plain explanatory line under a panel heading. */
export function Note({ children }: Readonly<{ children: ReactNode }>) {
  return <p className="cb-muted text-[13px] leading-relaxed">{children}</p>;
}

/** Said when the signed-in role is not the one that acts on a gate. */
export function OtherActor({ stage }: Readonly<{ stage: StageId }>) {
  const t = useTranslations("Onboarding");
  return <p className="cb-faint mt-3 text-[12.5px]">{t(stage === "verification" ? "actorFinanceOrAdmin" : "actorAdmin")}</p>;
}
