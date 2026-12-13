"use client";

import { useEffect, useRef, type ReactNode, type SubmitEvent } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";

export type StepProgress = Readonly<{ labels: readonly string[]; current: number }>;

type Props = Readonly<{
  formId: string;
  /** Id of the step's heading, which labels the onboarding dialog. */
  titleId: string;
  progress: StepProgress;
  title: string;
  intro: ReactNode;
  /** A way out at the top, e.g. "Save and sign out". */
  leave?: ReactNode;
  /** The footer's buttons and status line. */
  footer: ReactNode;
  onSubmit: (e: SubmitEvent<HTMLFormElement>) => void;
  children: ReactNode;
}>;

/**
 * One step of the onboarding modal: the step count and progress bar, a
 * scrolling body under the step's heading, and a fixed footer. The heading
 * takes focus when the step appears, so keyboard and screen-reader users
 * start at the new step; key the frame by step to move focus on each change.
 */
export function StepFrame({ formId, titleId, progress, title, intro, leave, footer, onSubmit, children }: Props) {
  const t = useTranslations("Onboarding");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <form id={formId} onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="grid gap-3.5 px-7 pt-5 max-sm:px-5">
        <div className="flex min-h-10 items-center justify-between gap-3">
          <span className="m-faint text-[13px]">
            {t("stepCount", { n: progress.current + 1, total: progress.labels.length })}
          </span>
          {leave}
        </div>
        <StepList progress={progress} />
      </div>
      <div className="m-scroll grid min-h-0 flex-1 content-start gap-5 overflow-y-auto px-7 py-6 max-sm:px-5">
        <div className="grid gap-1">
          {/* tabIndex -1: focus is moved here when the step appears; it is not a tab stop */}
          <h2 ref={heading} id={titleId} tabIndex={-1} className="text-[22px] font-semibold tracking-[-0.02em]">
            {title}
          </h2>
          <div className="m-faint text-[14px]">{intro}</div>
        </div>
        {children}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-(--m-line) px-7 py-4 max-sm:px-5">{footer}</div>
    </form>
  );
}

function StepList({ progress }: Readonly<{ progress: StepProgress }>) {
  const t = useTranslations("Onboarding");
  return (
    <ol className="grid auto-cols-fr grid-flow-col gap-2" aria-label={t("stepsLabel")}>
      {progress.labels.map((label, n) => {
        const done = n < progress.current;
        const here = n === progress.current;
        return (
          <li key={label} aria-current={here ? "step" : undefined} className="grid gap-1.5">
            <span
              className={`h-1 rounded-full ${done || here ? "bg-(--cb-pill)" : "bg-(--cb-line-2)"}`}
              aria-hidden="true"
            />
            <span className={`flex items-center gap-1 text-[12px] font-semibold ${here ? "" : "cb-faint"}`}>
              {done && <Check size={13} strokeWidth={2.2} aria-hidden="true" />}
              {label}
              {done && <span className="sr-only">{t("stepDone")}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** A labelled text input with its hint and error, for the agreement and payout steps. */
export function TextField({
  id,
  label,
  value,
  error,
  hint,
  autoComplete,
  wide,
  onChange,
}: Readonly<{
  id: string;
  label: string;
  value: string;
  error?: string;
  hint?: string;
  autoComplete?: string;
  wide?: boolean;
  onChange: (value: string) => void;
}>) {
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`grid min-w-0 content-start gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type="text"
        required
        dir="auto"
        autoComplete={autoComplete}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={described}
        className="m-input"
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && (
        <span id={`${id}-hint`} className="cb-faint text-[12px]">
          {hint}
        </span>
      )}
      {error && (
        <span id={`${id}-error`} className="text-[12px] font-semibold text-(--m-red-700)">
          {error}
        </span>
      )}
    </div>
  );
}
