"use client";

import type { ReactNode } from "react";
import { CircleAlert, RotateCw } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CustomerStatus } from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { useDateFormat } from "../format/use-date-format";
import type { FailureKey } from "./customers-model";

/** The list view's heading, focused when coming back from a detail. */
export const LIST_HEADING = "customers-list-title";
export const DETAIL_HEADING = "customer-detail-title";

/** A customer's status in words; never colour alone. */
export function StatusBadge({ status }: Readonly<{ status: CustomerStatus }>) {
  const t = useTranslations("Customers");
  return <span className="cb-well cb-muted inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold">{t(`status_${status}`)}</span>;
}

/** A read that showed nothing: why, and that no customer data is on screen. */
export function ReadProblem({ failure, onRetry }: Readonly<{ failure: FailureKey; onRetry?: () => void }>) {
  const t = useTranslations("Customers");
  const tCommon = useTranslations("Common");
  return (
    <div className="flex flex-wrap items-start gap-3">
      <p role="alert" className="m-alert min-w-0 flex-1 text-[13px]" data-tone="error">
        <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
        <span>{t(failure)} {t("noDataShown")}</span>
      </p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="m-btn">
          <RotateCw size={14} aria-hidden="true" />{tCommon("retry")}
        </button>
      )}
    </div>
  );
}

export function Freshness({ at }: Readonly<{ at: string }>) {
  const t = useTranslations("Customers");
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
  const t = useTranslations("Customers");
  return (
    <div role="status" aria-label={t("loading")} className="grid gap-4">
      <div aria-hidden="true" className="grid gap-4">
        <div className="flex flex-wrap gap-3">
          <div className="cb-well h-9 w-48 animate-pulse rounded-full" />
          <div className="cb-well h-9 w-72 animate-pulse rounded-full" />
        </div>
        <div className="cb-pane grid gap-3 p-5">
          {["a", "b", "c"].map((k) => <div key={k} className="cb-well h-12 animate-pulse rounded-2xl" />)}
        </div>
      </div>
    </div>
  );
}

/** The page could not load at all: no customer data, the last refresh and a retry. */
export function Unavailable({ lastRefreshedAt, onRetry }: Readonly<{ lastRefreshedAt: string | null; onRetry?: () => void }>) {
  const t = useTranslations("Customers");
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
