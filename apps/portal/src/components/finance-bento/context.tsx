"use client";

import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePrefersReducedMotion } from "../shared/hooks";
import { buildSeries, moneyFormatter, type MoneyFormat } from "./lib";
import type { Currency, FinanceBentoData, Period, SeriesPoint } from "./types";

type TipRow = [label: string, value: string, color?: string];
type TipApi = { show: (x: number, y: number, title: string, rows: TipRow[]) => void; hide: () => void };

interface FinanceState {
  data: FinanceBentoData;
  period: Period;
  currency: Currency;
  money: MoneyFormat;
  /** Points for the current period, oldest first. */
  series: SeriesPoint[];
  /** The newest point of the series. */
  latest: SeriesPoint;
  reduce: boolean;
  tip: TipApi;
}

const FinanceContext = createContext<FinanceState | null>(null);

export function useFinance(): FinanceState {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error("useFinance must be used inside <FinanceProvider>");
  return ctx;
}

const EMPTY_POINT: SeriesPoint = { d: new Date(0), l: "", fiat: 0, stocks: 0, crypto: 0 };

/** Holds the period and currency, the derived series and the shared tooltip. */
export function FinanceProvider({
  data,
  period,
  currency,
  children,
}: Readonly<{ data: FinanceBentoData; period: Period; currency: Currency; children: ReactNode }>) {
  const reduce = usePrefersReducedMotion();
  const [tip, setTip] = useState<{ x: number; y: number; title: string; rows: TipRow[] } | null>(null);
  const tipApi = useMemo<TipApi>(
    () => ({ show: (x, y, title, rows) => setTip({ x, y, title, rows }), hide: () => setTip(null) }),
    [],
  );
  const series = useMemo(() => buildSeries(data.history, period), [data.history, period]);
  const value = useMemo<FinanceState>(
    () => ({
      data,
      period,
      currency,
      money: moneyFormatter(currency),
      series,
      latest: series.at(-1) ?? EMPTY_POINT,
      reduce,
      tip: tipApi,
    }),
    [data, period, currency, series, reduce, tipApi],
  );
  return (
    <FinanceContext.Provider value={value}>
      {children}
      <Tooltip tip={tip} />
    </FinanceContext.Provider>
  );
}

function Tooltip({ tip }: Readonly<{ tip: { x: number; y: number; title: string; rows: readonly TipRow[] } | null }>) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  useLayoutEffect(() => {
    if (!tip || !box.current) return;
    const r = box.current.getBoundingClientRect();
    let left = tip.x + 16,
      top = tip.y - r.height - 14;
    if (left + r.width > window.innerWidth - 8) left = tip.x - r.width - 16;
    if (top < 8) top = tip.y + 16;
    setPos({ left, top });
  }, [tip]);
  return (
    <div ref={box} role="tooltip" className={`tip ${tip ? "on" : ""}`} style={pos}>
      {tip && (
        <>
          <div className="t">{tip.title}</div>
          {tip.rows.map(([k, v, c]) => (
            <div key={k} className="r">
              <span>
                {c && <i style={{ background: c }} />}
                {k}
              </span>
              <b>{v}</b>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
