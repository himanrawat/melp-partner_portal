"use client";

import { useTranslations } from "next-intl";
import type { Payout, PayoutsResponse } from "@melp/contracts/draft";
import { Amount } from "../format/amount";
import { useDateFormat } from "../format/use-date-format";
import type { EarningsApi } from "./earnings-api";
import type { AccessLoss } from "./earnings-model";
import { StatePanel } from "../state/state-panel";
import { Freshness, HEADING, Section, SectionLoading, SectionProblem } from "./earnings-parts";
import { useRead } from "./use-read";

type Props = Readonly<{ api: EarningsApi; onAccessLost: (loss: AccessLoss) => void; className?: string }>;

/** Payout status, newest first, with the next run from the payout policy. */
export function PayoutsSection({ api, onAccessLost, className }: Props) {
  const t = useTranslations("Earnings");
  const [read, retry] = useRead(api.payouts, onAccessLost);
  const again = () => {
    retry();
    document.getElementById(HEADING.payouts)?.focus();
  };
  const aside = read.status === "ready" ? <Freshness at={read.data.refreshedAt} /> : null;
  return (
    <Section
      id={HEADING.payouts}
      title={t("payoutsTitle")}
      i={3}
      busy={read.status === "loading"}
      aside={aside}
      className={className}
    >
      {read.status === "loading" && <SectionLoading label={t("loadingPayouts")} rows={2} />}
      {read.status === "failed" && (
        <SectionProblem title={t("payoutsFailedTitle")} failure={read.failure} onRetry={again} />
      )}
      {read.status === "ready" && <PayoutsBody payouts={read.data} />}
    </Section>
  );
}

function PayoutsBody({ payouts }: Readonly<{ payouts: PayoutsResponse }>) {
  const t = useTranslations("Earnings");
  const fmt = useDateFormat();
  const nextRun =
    payouts.nextRunOn === null ? null : (
      <p className="cb-muted px-5 pt-4 text-[13px] max-sm:px-4">
        {t("nextRun", { date: fmt.calendarDay(payouts.nextRunOn) })}
      </p>
    );
  if (payouts.items.length === 0) {
    return (
      <div className="grid gap-1">
        {nextRun}
        <StatePanel
          kind="empty"
          size="compact"
          headingLevel={3}
          className="p-5 max-sm:p-4"
          title={t("noPayoutsTitle")}
          description={t("noPayoutsBody")}
        />
      </div>
    );
  }
  return (
    <div className="grid gap-1">
      {nextRun}
      <ul className="grid">
        {payouts.items.map((payout) => (
          <PayoutRow key={payout.id} payout={payout} />
        ))}
      </ul>
    </div>
  );
}

function PayoutRow({ payout }: Readonly<{ payout: Payout }>) {
  const t = useTranslations("Earnings");
  const fmt = useDateFormat();
  const period = t("period", { start: fmt.calendarDay(payout.periodStart), end: fmt.calendarDay(payout.periodEnd) });
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 border-t border-(--cb-line) px-5 py-3 first:border-t-0 max-sm:px-4">
      <span className="text-[13.5px] font-semibold">{period}</span>
      <span className="text-[13.5px] font-semibold">
        <Amount money={payout.amount} />
      </span>
      <span className="cb-muted col-span-2 text-[12.5px] leading-snug">
        <PayoutState payout={payout} />
      </span>
    </li>
  );
}

/** The payout's state in words, with its day and reference where it has them. */
function PayoutState({ payout }: Readonly<{ payout: Payout }>) {
  const t = useTranslations("Earnings");
  const fmt = useDateFormat();
  if (payout.status === "paid" && payout.paidOn !== null && payout.reference !== null) {
    return (
      <>
        {t("withReference", {
          text: t("payout_paid", { date: fmt.calendarDay(payout.paidOn) }),
          reference: payout.reference,
        })}
      </>
    );
  }
  if (payout.status === "scheduled" && payout.scheduledOn !== null)
    return <>{t("payout_scheduled", { date: fmt.calendarDay(payout.scheduledOn) })}</>;
  if (payout.status === "failed" && payout.failure !== null) return <>{t(`payout_failed_${payout.failure}`)}</>;
  return <>{t("payout_preparing")}</>;
}
