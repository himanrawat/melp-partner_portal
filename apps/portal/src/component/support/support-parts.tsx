"use client";

import { CircleAlert, ExternalLink, LifeBuoy, Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import type { SupportCaseStatus, SupportContact } from "@melp/contracts/draft";
import { useDateFormat } from "../format/use-date-format";
import type { FailureKey } from "./support-model";

/** Headings the page moves focus to. */
export const HEADING = {
  page: "support-title",
  cases: "support-cases-title",
} as const;

/** Palette tokens for each status dot, as the Corbel orders table draws them; the words always go with it. */
const STATUS_DOT: Readonly<Record<SupportCaseStatus, string>> = {
  open: "var(--cb-primary)",
  in_progress: "var(--cb-primary)",
  waiting_on_partner: "var(--cb-warn)",
  resolved: "var(--cb-up)",
  closed: "var(--cb-line-2)",
};

/** A case's status in words, with a dot in its tone; never colour alone. */
export function StatusDot({ status }: Readonly<{ status: SupportCaseStatus }>) {
  const t = useTranslations("Support");
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium whitespace-nowrap">
      <span className="h-2 w-2 flex-none rounded-full" style={{ background: STATUS_DOT[status] }} aria-hidden="true" />
      {t(`status_${status}`)}
    </span>
  );
}

export function Freshness({ at }: Readonly<{ at: string }>) {
  const t = useTranslations("Support");
  const fmt = useDateFormat();
  return (
    <time dateTime={at} className="cb-faint text-[12px]">
      {t("refreshed", { time: fmt.moment(at) })}
    </time>
  );
}

/** A failed call: why, and what stayed as it was. */
export function Problem({ failure, kept }: Readonly<{ failure: FailureKey; kept?: "keptDraft" }>) {
  const t = useTranslations("Support");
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
 * the case list heading's id while loading, so focus moved by Try again lands
 * here (tabIndex -1: focusable by script only) and then on the loaded heading.
 */
export function Placeholder({ label }: Readonly<{ label: string }>) {
  return (
    <div id={HEADING.cases} tabIndex={-1} role="status" aria-label={label} className="grid gap-4 rounded-[22px]">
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

/** Melp support outside the portal, as the API publishes it: always an email, and hours and a help centre when there are. */
export function ContactCard({ contact }: Readonly<{ contact: SupportContact }>) {
  const t = useTranslations("Support");
  return (
    <section aria-labelledby="support-contact-title" className="cb-pane grid content-start gap-3 p-5 max-sm:p-4">
      <div className="flex items-center gap-2">
        <LifeBuoy size={17} strokeWidth={1.6} aria-hidden="true" className="cb-muted" />
        <h2 id="support-contact-title" className="text-[15px] font-semibold">
          {t("contactTitle")}
        </h2>
      </div>
      <p className="cb-muted text-[13px] leading-relaxed">{t("contactBody")}</p>
      <a href={`mailto:${contact.email}`} className="m-btn m-btn-quiet h-9 justify-start px-3 text-[13px]">
        <Mail size={15} aria-hidden="true" />
        <span dir="ltr" className="truncate">
          {contact.email}
        </span>
      </a>
      {contact.helpUrl !== null && (
        <a
          href={contact.helpUrl}
          target="_blank"
          rel="noreferrer"
          className="m-btn m-btn-quiet h-9 justify-start px-3 text-[13px]"
        >
          <ExternalLink size={15} aria-hidden="true" />
          {t("helpCentre")}
          <span className="sr-only">{t("opensNewTab")}</span>
        </a>
      )}
      <dl className="grid gap-2 border-t border-(--cb-line) pt-3 text-[12.5px]">
        <div className="grid gap-0.5">
          <dt className="cb-faint">{t("hoursLabel")}</dt>
          <dd className="font-medium" dir="auto">
            {contact.hours ?? t("hoursNone")}
          </dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="cb-faint">{t("firstReplyLabel")}</dt>
          <dd className="font-medium">
            {contact.firstReplyHours === null
              ? t("firstReplyNone")
              : t("firstReplyHours", { hours: contact.firstReplyHours })}
          </dd>
        </div>
      </dl>
    </section>
  );
}
