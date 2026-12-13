"use client";

import { useTranslations } from "next-intl";
import type { CurrencyTotals, EarningStatus, EarningsTotals } from "@melp/contracts/draft";
import { Amount } from "../format/amount";
import { useDateFormat } from "../format/use-date-format";
import { StatePanel } from "../state/state-panel";
import type { EarningsApi } from "./earnings-api";
import type { AccessLoss } from "./earnings-model";
import { Freshness, HEADING, Section, SectionLoading, SectionProblem } from "./earnings-parts";
import { useRead } from "./use-read";

/** The four totals, in the order money moves. */
const TOTALS: readonly EarningStatus[] = ["accrued", "eligible", "held", "paid"];

type Props = Readonly<{ api: EarningsApi; onAccessLost: (loss: AccessLoss) => void }>;

/**
 * Accrued, eligible, held and paid. A failed read or a failed reconciliation
 * shows why and no figure, never a zero (docs/PHASES.md, Screens: Earnings).
 */
export function TotalsSection({ api, onAccessLost }: Props) {
  const t = useTranslations("Earnings");
  const [read, retry] = useRead(api.totals, onAccessLost);
  const again = () => {
    retry();
    document.getElementById(HEADING.totals)?.focus();
  };
  const aside = read.status === "ready" ? <Freshness at={read.data.refreshedAt} /> : null;
  return (
    <Section id={HEADING.totals} title={t("totalsTitle")} i={1} busy={read.status === "loading"} aside={aside}>
      {read.status === "loading" && <SectionLoading label={t("loadingTotals")} rows={1} tall />}
      {read.status === "failed" && (
        <SectionProblem title={t("totalsFailedTitle")} failure={read.failure} onRetry={again} />
      )}
      {read.status === "ready" && <TotalsBody totals={read.data} />}
    </Section>
  );
}

function TotalsBody({ totals }: Readonly<{ totals: EarningsTotals }>) {
  if (totals.reconciliation === "failed") return <Unreconciled lastReconciledAt={totals.lastReconciledAt} />;
  if (totals.currencies.length === 0) return <NothingYet />;
  const many = totals.currencies.length > 1;
  return (
    <div className="grid gap-4 p-5 max-sm:p-4">
      {totals.currencies.map((row) => (
        <CurrencyRow key={row.currency} row={row} labelled={many} />
      ))}
    </div>
  );
}

/** One currency's four totals; amounts in different currencies are never added together. */
function CurrencyRow({ row, labelled }: Readonly<{ row: CurrencyTotals; labelled: boolean }>) {
  const t = useTranslations("Earnings");
  return (
    <div className="grid gap-2">
      {labelled && (
        <h3 className="cb-muted text-[12px] font-semibold">{t("inCurrency", { currency: row.currency })}</h3>
      )}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TOTALS.map((status) => (
          <div key={status} className="cb-well grid content-start gap-1 rounded-2xl p-4 max-sm:p-3">
            <dt className="text-[12.5px] font-semibold">{t(`status_${status}`)}</dt>
            <dd className="text-[20px] font-semibold tracking-[-0.02em] max-sm:text-[17px]">
              <Amount money={row[status]} />
            </dd>
            <dd className="cb-muted text-[12px] leading-snug">{t(`meaning_${status}`)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** The ledger and payouts don't agree right now: no figure is shown, so nothing reads as zero. */
function Unreconciled({ lastReconciledAt }: Readonly<{ lastReconciledAt: string | null }>) {
  const t = useTranslations("Earnings");
  const fmt = useDateFormat();
  return (
    <StatePanel
      kind="pending"
      size="compact"
      headingLevel={3}
      live
      className="p-5 max-sm:p-4"
      title={t("unreconciledTitle")}
      description={t("unreconciledBody")}
      detail={
        lastReconciledAt === null ? (
          t("neverReconciled")
        ) : (
          <time dateTime={lastReconciledAt}>{t("lastReconciled", { time: fmt.moment(lastReconciledAt) })}</time>
        )
      }
    />
  );
}

/** Nothing has accrued yet: when money can accrue, instead of a row of zeros. */
function NothingYet() {
  const t = useTranslations("Earnings");
  return (
    <StatePanel
      kind="empty"
      size="compact"
      headingLevel={3}
      className="max-w-3xl p-5 max-sm:p-4"
      title={t("noneTitle")}
      description={t("howAccrues")}
    />
  );
}
