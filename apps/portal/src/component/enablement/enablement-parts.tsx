"use client";

import { ArrowLeft, CircleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { CourseStatus } from "@melp/contracts/draft";
import { useDateFormat } from "../format/use-date-format";
import { RetryButton } from "../state/retry-button";
import { StatePanel } from "../state/state-panel";
import type { CompletionFailure, FailureKey } from "./enablement-model";

/** Headings the page moves focus to: the list view, a course, and the certifications section. */
export const HEADING = {
  courses: "enablement-courses-title",
  course: "enablement-course-title",
  certifications: "enablement-certifications-title",
  /** The page-level notice when the session ends or access is withdrawn. */
  access: "enablement-access-title",
} as const;

/** Statuses that ask something of the member, shown in the stronger pill. */
const NEEDS_MEMBER: ReadonlySet<CourseStatus> = new Set(["in_progress"]);

/** A course's status in words; never colour alone. */
export function CourseStatusBadge({ status }: Readonly<{ status: CourseStatus }>) {
  const t = useTranslations("Enablement");
  const tone = NEEDS_MEMBER.has(status) ? "bg-(--cb-pill) text-(--cb-on-pill)" : "cb-well cb-muted";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap ${tone}`}
    >
      {t(`status_${status}`)}
    </span>
  );
}

/**
 * How far along something is: the words carry the value, and the bar only
 * shows it, so it is hidden from assistive technology.
 */
export function ProgressLine({ done, total, label }: Readonly<{ done: number; total: number; label: string }>) {
  const locale = useLocale();
  const share = total === 0 ? 0 : done / total;
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(share);
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
        <span className="cb-muted">{label}</span>
        <span className="font-semibold tabular-nums">{percent}</span>
      </div>
      <div aria-hidden="true" className="cb-well h-1.5 overflow-hidden rounded-full">
        <div className="h-full rounded-full bg-(--cb-pill)" style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  );
}

export function Freshness({ at }: Readonly<{ at: string }>) {
  const t = useTranslations("Enablement");
  const fmt = useDateFormat();
  return (
    <time dateTime={at} className="cb-faint text-[12px]">
      {t("refreshed", { time: fmt.moment(at) })}
    </time>
  );
}

/** A failed change inside a working card: why, and what stayed as it was. Failed reads use StatePanel. */
export function Problem({
  failure,
  kept,
}: Readonly<{ failure: CompletionFailure | "failSaveUnavailable"; kept: "progressKept" | "nothingChanged" | null }>) {
  const t = useTranslations("Enablement");
  const text = kept === null ? t(failure) : `${t(failure)} ${t(kept)}`;
  return (
    <p role="alert" className="m-alert text-[13px]" data-tone="error">
      <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
      <span>{text}</span>
    </p>
  );
}

/** Placeholders in the shape of what is loading, announced once. */
export function Placeholder({
  label,
  rows = 3,
  tall = false,
}: Readonly<{ label: string; rows?: number; tall?: boolean }>) {
  const keys = Array.from({ length: rows }, (_, n) => `row-${n}`);
  return (
    <div role="status" aria-label={label} className="grid gap-3">
      {keys.map((key) => (
        <div key={key} aria-hidden="true" className={`cb-well animate-pulse rounded-2xl ${tall ? "h-28" : "h-12"}`} />
      ))}
    </div>
  );
}

export function BackButton({ onBack }: Readonly<{ onBack: () => void }>) {
  const t = useTranslations("Enablement");
  return (
    <button
      type="button"
      onClick={onBack}
      className="cb-muted inline-flex w-fit items-center gap-1.5 text-[13px] font-semibold hover:text-(--cb-text)"
    >
      <ArrowLeft size={15} aria-hidden="true" className="rtl:-scale-x-100" />
      {t("back")}
    </button>
  );
}

/** A quiet refresh failed while earlier data is on screen: that data stays, and the page says so with Try again. */
export function StaleNotice({ failure, onRetry }: Readonly<{ failure: FailureKey; onRetry: () => void }>) {
  const t = useTranslations("Enablement");
  const tCommon = useTranslations("Common");
  return (
    <StatePanel
      kind="loadFailed"
      size="compact"
      headingLevel={3}
      live
      title={t("staleTitle")}
      description={`${t(failure)} ${t("staleBody")}`}
      actions={<RetryButton label={tCommon("retry")} onRetry={onRetry} />}
    />
  );
}
