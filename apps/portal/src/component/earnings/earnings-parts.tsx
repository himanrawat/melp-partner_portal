"use client";

import type { ReactNode } from "react";
import { CircleAlert, RotateCw } from "lucide-react";
import { useTranslations } from "next-intl";
import type { EarningStatus } from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { useDateFormat } from "../format/use-date-format";
import type { FailureKey } from "./earnings-model";

/** Headings of the page's sections; each names its section landmark and takes focus when the section is read again. */
export const HEADING = {
  totals: "earnings-totals-title",
  ledger: "earnings-ledger-title",
  payouts: "earnings-payouts-title",
  terms: "earnings-terms-title",
  lost: "earnings-lost-title",
} as const;

/** Statuses held back by Melp, shown in the stronger pill. */
const NEEDS_ATTENTION: ReadonlySet<EarningStatus> = new Set(["held"]);

/** Where an entry stands in words; never colour alone. */
export function StatusBadge({ status }: Readonly<{ status: EarningStatus }>) {
  const t = useTranslations("Earnings");
  const tone = NEEDS_ATTENTION.has(status) ? "bg-(--cb-pill) text-(--cb-on-pill)" : "cb-well cb-muted";
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${tone}`}>{t(`status_${status}`)}</span>;
}

export function Freshness({ at }: Readonly<{ at: string }>) {
  const t = useTranslations("Earnings");
  const fmt = useDateFormat();
  return <time dateTime={at} className="cb-faint text-[12px]">{t("refreshed", { time: fmt.moment(at) })}</time>;
}

type SectionProps = Readonly<{
  /** The heading's id, from HEADING. */
  id: string;
  title: string;
  /** Landing order on first paint. */
  i: number;
  /** The read is under way. */
  busy?: boolean;
  /** Shown at the end of the header: freshness, or a filter. */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}>;

/** One section of the page: a landmark named by its heading, with its own freshness. */
export function Section({ id, title, i, busy = false, aside, className = "", children }: SectionProps) {
  return (
    <Land i={i} className={`cb-pane min-w-0 overflow-hidden ${className}`} aria-labelledby={id} aria-busy={busy}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-(--cb-line) px-5 py-3 max-sm:px-4">
        {/* tabIndex -1: focus moves here after Try again; it is not a tab stop */}
        <h2 id={id} tabIndex={-1} className="text-[15px] font-semibold">{title}</h2>
        {aside}
      </header>
      {children}
    </Land>
  );
}

/** A section read that showed nothing: why, that no amount is shown, and Try again. */
export function SectionProblem({ failure, onRetry }: Readonly<{ failure: FailureKey; onRetry: () => void }>) {
  const t = useTranslations("Earnings");
  const tCommon = useTranslations("Common");
  return (
    <div className="flex flex-wrap items-start gap-3 p-5 max-sm:p-4">
      <p role="alert" className="m-alert min-w-0 flex-1 text-[13px]" data-tone="error">
        <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
        <span>{t(failure)} {t("noAmountShown")}</span>
      </p>
      <button type="button" onClick={onRetry} className="m-btn">
        <RotateCw size={14} aria-hidden="true" />{tCommon("retry")}
      </button>
    </div>
  );
}

/** A section's placeholder while it reads: rows of the section's shape, announced once. */
export function SectionLoading({ label, rows = 3, tall = false }: Readonly<{ label: string; rows?: number; tall?: boolean }>) {
  const keys = Array.from({ length: rows }, (_, n) => `row-${n}`);
  return (
    <div role="status" aria-label={label} className="grid gap-3 p-5 max-sm:p-4">
      {keys.map((key) => <div key={key} aria-hidden="true" className={`cb-well animate-pulse rounded-2xl ${tall ? "h-20" : "h-10"}`} />)}
    </div>
  );
}

/** A labelled fact row. */
export function Fact({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="grid gap-0.5 border-t border-(--cb-line) py-2.5 text-[13px] first:border-t-0 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] sm:gap-4">
      <dt className="cb-muted" dir="auto">{label}</dt>
      <dd className="min-w-0 wrap-break-word font-medium sm:text-end">{children}</dd>
    </div>
  );
}
