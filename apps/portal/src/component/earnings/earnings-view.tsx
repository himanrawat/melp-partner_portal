"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Land } from "../../components/corbel/components/land";
import { RetryButton } from "../state/retry-button";
import { StatePanel } from "../state/state-panel";
import type { EarningsApi } from "./earnings-api";
import type { ApiResult } from "../../lib/api/result";
import { failureKey, isAccessLoss, type AccessLoss } from "./earnings-model";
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

type SectionId = "totals" | "ledger" | "payouts" | "terms";
type Lost = Readonly<{ loss: AccessLoss; section: SectionId }>;

/** The read that confirms access to a section again: its first read, as the section makes it. */
function checkRead(api: EarningsApi, section: SectionId): Promise<ApiResult<unknown>> {
  switch (section) {
    case "totals":
      return api.totals();
    case "ledger":
      return api.ledger({ status: null, cursor: null });
    case "payouts":
      return api.payouts();
    case "terms":
      return api.terms();
  }
}

/**
 * The four sections read in parallel and fail on their own. A lost session or
 * a denial from any of them removes every section, so no amount stays on
 * screen. Try again first reads the section that was refused: only when that
 * read succeeds do the sections return (mounted afresh, so they read again).
 * Any other answer keeps the page hidden, so an outage on retry never brings
 * back amounts the denial covered.
 */
function Connected({ api }: Readonly<{ api: EarningsApi }>) {
  const [lost, setLost] = useState<Lost | null>(null);
  const [checking, setChecking] = useState(false);
  const [round, setRound] = useState(0);
  const lose = useMemo(() => {
    const at = (section: SectionId) => (loss: AccessLoss) => setLost((current) => current ?? { loss, section });
    return { totals: at("totals"), ledger: at("ledger"), payouts: at("payouts"), terms: at("terms") };
  }, []);
  if (lost !== null) {
    const again = async () => {
      setChecking(true);
      const result = await checkRead(api, lost.section);
      setChecking(false);
      if (result.kind !== "ok") {
        const failure = failureKey(result);
        // still refused: say why now; an outage leaves the reason that hid the page
        if (isAccessLoss(failure)) setLost({ loss: failure, section: lost.section });
        window.requestAnimationFrame(() => document.getElementById(HEADING.lost)?.focus());
        return;
      }
      setLost(null);
      setRound((n) => n + 1);
      // the focused Try again is gone once the sections return: focus moves to the first section's heading
      window.requestAnimationFrame(() => document.getElementById(HEADING.totals)?.focus());
    };
    return <AccessLost loss={lost.loss} checking={checking} onRetry={() => void again()} />;
  }
  return (
    <div key={round} className="grid gap-4 max-sm:gap-3">
      <TotalsSection api={api} onAccessLost={lose.totals} />
      <LedgerSection api={api} onAccessLost={lose.ledger} />
      <div className="grid gap-4 max-sm:gap-3 lg:grid-cols-12">
        <PayoutsSection api={api} onAccessLost={lose.payouts} className="lg:col-span-6" />
        <TermsSection api={api} onAccessLost={lose.terms} className="lg:col-span-6" />
      </div>
    </div>
  );
}

/** Access ended part way: why, that nothing is shown, and Try again. Its heading takes focus, as the section that had it is gone. */
function AccessLost({ loss, checking, onRetry }: Readonly<{ loss: AccessLoss; checking: boolean; onRetry: () => void }>) {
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
        actions={<RetryButton label={tCommon("retry")} onRetry={onRetry} busy={checking} busyLabel={t("checkingAccess")} />} />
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
