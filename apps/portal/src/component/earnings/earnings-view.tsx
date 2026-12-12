"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Land } from "../../components/corbel/components/land";
import { RetryButton } from "../state/retry-button";
import { StatePanel } from "../state/state-panel";
import type { EarningsApi } from "./earnings-api";
import type { AccessLoss } from "./earnings-model";
import { HEADING } from "./earnings-parts";
import { LedgerSection } from "./ledger-section";
import { PayoutsSection } from "./payouts-section";
import { TermsSection } from "./terms-section";
import { TotalsSection } from "./totals-section";

export type EarningsViewProps = Readonly<{
  /**
   * Where the page reads from. null: no earnings source yet (before backend
   * phase B-7), so the page explains how earnings work and shows no amount.
   */
  api: EarningsApi | null;
}>;

/** Earnings (docs/PHASES.md, UI-7): totals, ledger rows, payouts and My terms, each read on its own. */
export function EarningsView({ api }: EarningsViewProps) {
  if (api === null) return <NotConnected />;
  return <Connected api={api} />;
}

/**
 * The four sections read in parallel and fail on their own. A lost session or
 * a denial from any of them removes every section, so no amount stays on
 * screen; Try again mounts them afresh, which reads everything again.
 */
function Connected({ api }: Readonly<{ api: EarningsApi }>) {
  const [lost, setLost] = useState<AccessLoss | null>(null);
  const [round, setRound] = useState(0);
  if (lost !== null) {
    const again = () => {
      setLost(null);
      setRound((n) => n + 1);
    };
    return <AccessLost loss={lost} onRetry={again} />;
  }
  return (
    <div key={round} className="grid gap-4 max-sm:gap-3">
      <TotalsSection api={api} onAccessLost={setLost} />
      <LedgerSection api={api} onAccessLost={setLost} />
      <div className="grid gap-4 max-sm:gap-3 lg:grid-cols-12">
        <PayoutsSection api={api} onAccessLost={setLost} className="lg:col-span-6" />
        <TermsSection api={api} onAccessLost={setLost} className="lg:col-span-6" />
      </div>
    </div>
  );
}

/** Access ended part way: why, that nothing is shown, and Try again. Its heading takes focus, as the section that had it is gone. */
function AccessLost({ loss, onRetry }: Readonly<{ loss: AccessLoss; onRetry: () => void }>) {
  const t = useTranslations("Earnings");
  const tCommon = useTranslations("Common");
  useEffect(() => {
    document.getElementById(HEADING.lost)?.focus();
  }, []);
  return (
    <Land immediate className="cb-pane max-w-3xl p-6 max-sm:p-5" aria-labelledby={HEADING.lost}>
      {/* focus moves to the heading when the sections are removed */}
      <StatePanel kind="noAccess" layout="split" live headingId={HEADING.lost} focusableHeading title={t("lostTitle")}
        description={`${t(loss)} ${t("noAmountShown")}`}
        actions={<RetryButton label={tCommon("retry")} onRetry={onRetry} />} />
    </Land>
  );
}

/** Before B-7: how earnings move, and that the account's ledger isn't connected yet. No figure, not even zero. */
function NotConnected() {
  const t = useTranslations("Earnings");
  const stages = ["accrued", "eligible", "held", "paid"] as const;
  return (
    <Land i={1} className="cb-pane grid max-w-3xl gap-5 p-6 max-sm:p-5" aria-labelledby={HEADING.totals}>
      <StatePanel kind="empty" layout="split" headingId={HEADING.totals} title={t("notConnectedTitle")} description={t("howAccrues")} />
      <dl className="grid gap-2 sm:grid-cols-2">
        {stages.map((status) => (
          <div key={status} className="cb-well grid gap-0.5 rounded-2xl p-3.5">
            <dt className="text-[13px] font-semibold">{t(`status_${status}`)}</dt>
            <dd className="cb-muted text-[12.5px] leading-snug">{t(`meaning_${status}`)}</dd>
          </div>
        ))}
      </dl>
      <p className="text-[13.5px] leading-relaxed">{t("notConnectedBody")}</p>
    </Land>
  );
}
