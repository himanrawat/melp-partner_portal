"use client";

/*
 * Finance Bento (21st.dev, romanvasnev/finance-bento), rebuilt as React
 * components. The original built its markup as HTML strings and drew the
 * charts by hand inside an effect; here each card is a component that reads
 * the period, currency and derived series from FinanceProvider.
 */

import { useEffect, useState } from "react";
import { CreditBadge } from "../shared/credit-badge";
import { AllocationCard } from "./components/allocation-card";
import { CashFlowCard } from "./components/cash-flow-card";
import { CryptoCard } from "./components/crypto-card";
import { CashCard, GoalsCard, PaymentsCard, ReturnCard } from "./components/kpi-cards";
import { NetWorthCard } from "./components/net-worth-card";
import { Seg } from "./components/primitives";
import { StocksCard } from "./components/stocks-card";
import { FinanceProvider } from "./context";
import { DEFAULT_CURRENCIES, PERIODS } from "./lib";
import { FINANCE_CSS } from "./styles";
import type { FinanceBentoProps, Period } from "./types";

export function FinanceBento({
  data,
  title = "Overview",
  subtitle = "",
  avatar,
  avatarAlt = "Profile",
  currencies = DEFAULT_CURRENCIES,
  credit = true,
  className = "",
  style,
}: Readonly<FinanceBentoProps>) {
  const [period, setPeriod] = useState<Period>("1Y");
  const [code, setCode] = useState(currencies[0]?.code ?? "USD");
  const currency = currencies.find((c) => c.code === code) ?? currencies[0] ?? DEFAULT_CURRENCIES[0]!;

  /* Cards rise in once the fonts are ready, so the dot figures measure correctly. */
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    let alive = true;
    const ready = document.fonts ? document.fonts.ready : Promise.resolve();
    void ready.then(() => {
      if (alive) setEntered(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className={`fpb ${className}`} style={style}>
      <style>{FINANCE_CSS}</style>
      <FinanceProvider data={data} period={period} currency={currency}>
        <div className="canvas">
          <div className="top">
            <h1>
              {title}
              <span>{subtitle}</span>
            </h1>
            <div className="ctrls">
              <Seg label="Period" items={PERIODS} value={period} onChange={setPeriod} />
              <Seg label="Currency" items={currencies.map((c) => c.code)} value={currency.code} onChange={setCode} />
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element -- avatar URL comes from the caller and may be any host */}
            {avatar && <img className="ava" alt={avatarAlt} src={avatar} />}
          </div>
          <div className={`grid ${entered ? "in" : ""}`}>
            <NetWorthCard index={0} />
            <AllocationCard index={1} />
            <ReturnCard index={2} />
            <CashCard index={3} />
            <PaymentsCard index={4} />
            <GoalsCard index={5} />
            <CashFlowCard index={6} />
            <CryptoCard index={7} />
            <StocksCard index={8} />
          </div>
        </div>
      </FinanceProvider>
      {credit && (
        <div className="vbrow">
          <CreditBadge dark />
        </div>
      )}
    </div>
  );
}
