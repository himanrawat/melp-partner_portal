"use client";

import { useLocale, useTranslations } from "next-intl";
import type { MyTermsResponse, TermsVersion } from "@melp/contracts/draft";
import { Amount } from "../format/amount";
import { formatBasisPoints } from "../format/percent";
import { useDateFormat } from "../format/use-date-format";
import type { EarningsApi } from "./earnings-api";
import type { AccessLoss } from "./earnings-model";
import { StatePanel } from "../state/state-panel";
import { Fact, Freshness, HEADING, Section, SectionLoading, SectionProblem } from "./earnings-parts";
import { useRead } from "./use-read";

type Props = Readonly<{ api: EarningsApi; onAccessLost: (loss: AccessLoss) => void; className?: string }>;

/**
 * My terms: the approved commission and payout terms that have started, as
 * the API sends them. Drafts, unapproved versions and versions whose start
 * day is ahead never arrive (the contract refuses them).
 */
export function TermsSection({ api, onAccessLost, className }: Props) {
  const t = useTranslations("Earnings");
  const [read, retry] = useRead(api.terms, onAccessLost);
  const again = () => {
    retry();
    document.getElementById(HEADING.terms)?.focus();
  };
  const aside = read.status === "ready" ? <Freshness at={read.data.refreshedAt} /> : null;
  return (
    <Section
      id={HEADING.terms}
      title={t("termsTitle")}
      i={4}
      busy={read.status === "loading"}
      aside={aside}
      className={className}
    >
      {read.status === "loading" && <SectionLoading label={t("loadingTerms")} rows={2} tall />}
      {read.status === "failed" && (
        <SectionProblem title={t("termsFailedTitle")} failure={read.failure} onRetry={again} />
      )}
      {read.status === "ready" && <TermsBody terms={read.data} />}
    </Section>
  );
}

function TermsBody({ terms }: Readonly<{ terms: MyTermsResponse }>) {
  const t = useTranslations("Earnings");
  if (terms.versions.length === 0) {
    return (
      <StatePanel
        kind="empty"
        size="compact"
        headingLevel={3}
        className="p-5 max-sm:p-4"
        title={t("noTermsTitle")}
        description={t("noTermsBody")}
      />
    );
  }
  return (
    <ul className="grid">
      {terms.versions.map((version) => (
        <TermsCard key={version.id} version={version} />
      ))}
    </ul>
  );
}

/** The calendar day before a YYYY-MM-DD day. */
export function dayBefore(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function TermsCard({ version }: Readonly<{ version: TermsVersion }>) {
  const t = useTranslations("Earnings");
  const fmt = useDateFormat();
  const from = fmt.calendarDay(version.effectiveFrom);
  const span =
    version.effectiveTo === null
      ? t("effectiveSince", { date: from })
      : // effectiveTo is the day the next version takes over, so this one's last day is the day before
        t("effectiveBetween", { start: from, end: fmt.calendarDay(dayBefore(version.effectiveTo)) });
  return (
    <li className="grid gap-2 border-t border-(--cb-line) px-5 py-4 first:border-t-0 max-sm:px-4">
      <div className="grid gap-0.5">
        <h3 className="text-[14px] font-semibold" dir="auto">
          {version.name}
        </h3>
        <p className="cb-faint text-[12px]">
          {t(`terms_${version.kind}`)} · {t("version", { number: version.version })} · {span} ·{" "}
          <time dateTime={version.approvedAt}>{t("approvedOn", { date: fmt.day(version.approvedAt) })}</time>
        </p>
      </div>
      <dl className="grid">
        <TermsFacts version={version} />
      </dl>
    </li>
  );
}

function TermsFacts({ version }: Readonly<{ version: TermsVersion }>) {
  const t = useTranslations("Earnings");
  const locale = useLocale();
  if (version.kind === "commission") {
    return (
      <>
        {version.rates.map((rate) => (
          <Fact key={rate.id} label={rate.label}>
            <bdi className="tabular-nums">{formatBasisPoints(locale, rate.bps)}</bdi>
          </Fact>
        ))}
      </>
    );
  }
  return (
    <>
      <Fact label={t("fact_minimum")}>
        <Amount money={version.minimum} />
      </Fact>
      <Fact label={t("fact_cadence")}>{t(`cadence_${version.cadence}`)}</Fact>
      <Fact label={t("fact_refundHold")}>{t("days", { count: version.refundHoldDays })}</Fact>
    </>
  );
}
