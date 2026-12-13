"use client";

import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useDateFormat } from "../format/use-date-format";
import type { FailureKey } from "./affiliates-model";

/** Headings the page moves focus to. */
export const HEADING = {
  page: "affiliates-title",
  links: "affiliates-links-title",
} as const;

export function Freshness({ at }: Readonly<{ at: string }>) {
  const t = useTranslations("Affiliates");
  const fmt = useDateFormat();
  return (
    <time dateTime={at} className="cb-faint text-[12px]">
      {t("refreshed", { time: fmt.moment(at) })}
    </time>
  );
}

/** A failed call: why, and what stayed as it was. */
export function Problem({ failure, kept }: Readonly<{ failure: FailureKey; kept?: "keptValues" }>) {
  const t = useTranslations("Affiliates");
  const text = kept === undefined ? t(failure) : `${t(failure)} ${t(kept)}`;
  return (
    <p role="alert" className="m-alert text-[13px]" data-tone="error">
      <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
      <span>{text}</span>
    </p>
  );
}

/**
 * Placeholders in the shape of what is loading, announced once. It carries
 * the list heading's id while loading, so focus moved by Try again lands
 * here (tabIndex -1: focusable by script only) and then on the loaded heading.
 */
export function Placeholder({ label }: Readonly<{ label: string }>) {
  return (
    <div id={HEADING.links} tabIndex={-1} role="status" aria-label={label} className="grid gap-4 rounded-[22px]">
      <div aria-hidden="true" className="grid grid-cols-2 gap-4 max-sm:gap-2.5 xl:grid-cols-4">
        {["a", "b", "c", "d"].map((k) => (
          <div key={k} className="cb-well h-24 animate-pulse rounded-[22px]" />
        ))}
      </div>
      <div aria-hidden="true" className="cb-pane grid gap-3 p-5">
        {["a", "b", "c"].map((k) => (
          <div key={k} className="cb-well h-12 animate-pulse rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

/** The four steps from a link to Earnings, in words: shown wherever there is no link yet. */
export function LinkFlow() {
  const t = useTranslations("Affiliates");
  const steps = ["flowCreate", "flowShare", "flowAttribute", "flowEarn"] as const;
  return (
    <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-label={t("flowLabel")}>
      {steps.map((key, i) => (
        <li key={key} className="grid content-start gap-1 rounded-2xl p-3.5 shadow-[inset_0_0_0_1px_var(--cb-line)]">
          <span className="cb-faint text-[12px] font-semibold">{t("flowStep", { n: i + 1 })}</span>
          <span className="text-[13px] font-semibold">{t(`${key}Title`)}</span>
          <span className="cb-muted text-[12.5px] leading-relaxed">{t(`${key}Body`)}</span>
        </li>
      ))}
    </ol>
  );
}
