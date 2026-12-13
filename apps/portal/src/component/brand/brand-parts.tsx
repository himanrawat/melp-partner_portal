"use client";

import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import type { BrandRequestStatus } from "@melp/contracts/draft";
import { useDateFormat } from "../format/use-date-format";
import type { FailureKey } from "./brand-model";

/** Headings the page moves focus to. */
export const HEADING = {
  page: "brand-kit-title",
  library: "brand-library-title",
  requests: "brand-requests-title",
} as const;

/** The panel the Library / Requests tabs control. */
export const TAB_PANEL = "brand-tab-panel";

/** Palette tokens for each status dot, as the Corbel orders table draws them; the words always go with it. */
const STATUS_DOT: Readonly<Record<BrandRequestStatus, string>> = {
  submitted: "var(--cb-primary)",
  changes_requested: "var(--cb-warn)",
  approved: "var(--cb-up)",
  declined: "var(--cb-line-2)",
  revoked: "var(--cb-down)",
};

/** A request's status in words, with a dot in its tone; never colour alone. */
export function StatusDot({ status }: Readonly<{ status: BrandRequestStatus }>) {
  const t = useTranslations("Brand");
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium whitespace-nowrap">
      <span className="h-2 w-2 flex-none rounded-full" style={{ background: STATUS_DOT[status] }} aria-hidden="true" />
      {t(`status_${status}`)}
    </span>
  );
}

export function Freshness({ at }: Readonly<{ at: string }>) {
  const t = useTranslations("Brand");
  const fmt = useDateFormat();
  return (
    <time dateTime={at} className="cb-faint text-[12px]">
      {t("refreshed", { time: fmt.moment(at) })}
    </time>
  );
}

/** A failed call: why, and what stayed as it was. */
export function Problem({
  failure,
  kept,
  id,
}: Readonly<{ failure: FailureKey | "failConflictForm"; kept?: "keptValues"; id?: string }>) {
  const t = useTranslations("Brand");
  const text = kept === undefined ? t(failure) : `${t(failure)} ${t(kept)}`;
  return (
    <p role="alert" id={id} className="m-alert text-[13px]" data-tone="error">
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
    <div role="status" aria-label={label} className={tall ? "grid gap-3 sm:grid-cols-2 xl:grid-cols-3" : "grid gap-3"}>
      {keys.map((key) => (
        <div key={key} aria-hidden="true" className={`cb-well animate-pulse rounded-2xl ${tall ? "h-44" : "h-12"}`} />
      ))}
    </div>
  );
}

/** A labelled fact row in the request sheet. */
export function Fact({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="grid gap-0.5 border-t border-(--cb-line) py-2.5 text-[13px] first:border-t-0 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
      <dt className="cb-muted">{label}</dt>
      <dd className="min-w-0 font-medium wrap-break-word" dir="auto">
        {children}
      </dd>
    </div>
  );
}
