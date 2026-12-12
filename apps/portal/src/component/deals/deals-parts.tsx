"use client";

import type { ReactNode } from "react";
import { CircleAlert, RotateCw } from "lucide-react";
import { useTranslations } from "next-intl";
import type { DealStatus } from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { useDateFormat } from "../format/use-date-format";
import type { FailureKey } from "./deals-model";

/** Statuses that need the partner, shown in the stronger pill. */
const NEEDS_PARTNER: ReadonlySet<DealStatus> = new Set(["info_requested", "conflict"]);

/** A record's status in words; never colour alone. */
export function StatusBadge({ status }: Readonly<{ status: DealStatus }>) {
  const t = useTranslations("Deals");
  const tone = NEEDS_PARTNER.has(status) ? "bg-(--cb-pill) text-(--cb-on-pill)" : "cb-well cb-muted";
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${tone}`}>{t(`status_${status}`)}</span>;
}

type ProblemKept = "kept" | "keptValues" | "keptFilters" | "noRowsShown" | "registrationClosed" | undefined;

/**
 * A failed request: why, and what stayed as it was (`kept`, left out when
 * nothing is known to have stayed). `change`: the failed request was a
 * change to a record, so an outage leaves its outcome unknown.
 */
export function Problem({ id, failure, kept, change = false }: Readonly<{ id?: string; failure: FailureKey; kept?: ProblemKept; change?: boolean }>) {
  const t = useTranslations("Deals");
  return (
    <p role="alert" id={id} className="m-alert text-[13px]" data-tone="error">
      <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
      <span>{problemText({ t, failure, kept, change })}</span>
    </p>
  );
}

type ProblemTextOptions = Readonly<{ t: (key: "changeUnconfirmed" | FailureKey | NonNullable<ProblemKept>) => string; failure: FailureKey; kept: ProblemKept; change: boolean }>;

/**
 * A change whose answer never arrived (an outage) may have gone through, so
 * it does not say "nothing has changed": it says the outcome is being
 * checked (the record is read again). What was typed is still kept.
 */
function problemText({ t, failure, kept, change }: ProblemTextOptions): string {
  if (change && failure === "failUnavailable") return kept === "keptValues" ? `${t("changeUnconfirmed")} ${t("keptValues")}` : t("changeUnconfirmed");
  return kept === undefined ? t(failure) : `${t(failure)} ${t(kept)}`;
}

export function Freshness({ at }: Readonly<{ at: string }>) {
  const t = useTranslations("Deals");
  const fmt = useDateFormat();
  return <time dateTime={at} className="cb-faint text-[12px]">{t("refreshed", { time: fmt.moment(at) })}</time>;
}

/** A labelled fact row. */
export function Fact({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="grid gap-0.5 border-t border-(--cb-line) py-2.5 text-[13px] first:border-t-0 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
      <dt className="cb-muted">{label}</dt>
      <dd className="min-w-0 wrap-break-word font-medium" dir="auto">{children}</dd>
    </div>
  );
}

export function Skeleton() {
  const t = useTranslations("Deals");
  return (
    <div role="status" aria-label={t("loading")} className="grid gap-4">
      <div aria-hidden="true" className="grid gap-4">
        <div className="flex flex-wrap gap-3">
          <div className="cb-well h-9 w-72 animate-pulse rounded-full" />
          <div className="cb-well h-9 w-40 animate-pulse rounded-full" />
        </div>
        <div className="cb-pane grid gap-3 p-5">
          {["a", "b", "c", "d"].map((k) => <div key={k} className="cb-well h-12 animate-pulse rounded-2xl" />)}
        </div>
      </div>
    </div>
  );
}

export function Unavailable({ lastRefreshedAt, onRetry }: Readonly<{ lastRefreshedAt: string | null; onRetry?: () => void }>) {
  const t = useTranslations("Deals");
  const tCommon = useTranslations("Common");
  const fmt = useDateFormat();
  return (
    <Land immediate className="cb-pane flex max-w-3xl flex-wrap items-start gap-3 p-6">
      <span className="cb-well grid h-10 w-10 flex-none place-items-center rounded-xl text-(--m-red-700)"><CircleAlert size={19} strokeWidth={1.6} aria-hidden="true" /></span>
      <div role="status" className="min-w-0 flex-1">
        <h2 className="text-[15px] font-semibold">{t("errorTitle")}</h2>
        <p className="cb-muted mt-0.5 text-[13px] leading-relaxed">{t("errorBody")}</p>
        <p className="cb-faint mt-1.5 text-[12px]">
          {lastRefreshedAt === null
            ? t("neverRefreshed")
            : <time dateTime={lastRefreshedAt}>{t("lastRefresh", { time: fmt.moment(lastRefreshedAt) })}</time>}
        </p>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="m-btn self-center">
          <RotateCw size={14} aria-hidden="true" />{tCommon("retry")}
        </button>
      )}
    </Land>
  );
}

/** The list view's heading, focused when coming back from a detail or the form. */
export const LIST_HEADING = "deals-list-title";
