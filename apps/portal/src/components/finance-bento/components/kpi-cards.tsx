"use client";

import { useFinance } from "../context";
import { PERIOD_SPAN, T3 } from "../lib";
import { FinanceCard, TickBar, Tween } from "./primitives";

/* Fallbacks when data.cash is absent: free cash as a share of fiat, and a monthly spend. */
const FREE_CASH_SHARE = 0.42;
const MONTHLY_SPEND = 2100;
const RUNWAY_MONTHS = 12;

/** Solid accent tile: growth of stocks plus crypto over the period. */
export function ReturnCard({ index }: Readonly<{ index: number }>) {
  const { series: D, latest, money, period } = useFinance();
  const first = D[0] ?? latest;
  const inv0 = first.stocks + first.crypto,
    inv1 = latest.stocks + latest.crypto;
  const r = ((inv1 - inv0) / (inv0 || 1)) * 100;
  return (
    <FinanceCard label="Portfolio return" className="h2 kpi" gradient="lime" index={index}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="cap">Portfolio return</div>
        <span className="chip">+{money(inv1 - inv0, { compact: true })}</span>
      </div>
      <div style={{ position: "absolute", left: 22, bottom: 32, display: "flex", alignItems: "center", gap: 8 }}>
        <svg width="30" height="36" viewBox="0 0 34 40" aria-hidden="true">
          <path
            d="M17 37V5M5 17L17 5l12 12"
            fill="none"
            stroke="#fff"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <Tween value={r} format={(v) => v.toFixed(1) + "%"} className="big" style={{ fontSize: 52 }} />
      </div>
      <div className="muted" style={{ position: "absolute", left: 24, bottom: 14, fontSize: 11.5 }}>
        Stocks + crypto · {PERIOD_SPAN[period]}
      </div>
    </FinanceCard>
  );
}

/** Free cash and how many months it covers, on a 12-month tick ruler. */
export function CashCard({ index }: Readonly<{ index: number }>) {
  const { data, latest, money } = useFinance();
  const free = data.cash?.free ?? latest.fiat * FREE_CASH_SHARE;
  const months = free / (data.cash?.monthlySpend ?? MONTHLY_SPEND);
  return (
    <FinanceCard label="Free cash" className="h2 kpi" glass index={index}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="cap">Free cash</div>
        <span className="muted">Runway</span>
      </div>
      <div className="row" style={{ marginTop: 14, alignItems: "baseline", justifyContent: "space-between" }}>
        <Tween value={free} format={(x) => money(x)} className="big" style={{ fontSize: 38 }} />
        <span className="mono" style={{ fontSize: 20, fontWeight: 500 }}>
          <Tween value={months} format={(x) => x.toFixed(1)} />
          <span className="muted" style={{ fontSize: 12 }}>
            {" "}
            mo
          </span>
        </span>
      </div>
      <TickBar
        fraction={months / RUNWAY_MONTHS}
        count={36}
        height={22}
        major={6}
        ticks={[2, 8, 20]}
        animate="stroke"
        style={{
          position: "absolute",
          left: 24,
          right: 24,
          bottom: 22,
          width: "calc(100% - 48px)",
          overflow: "visible",
        }}
        label={
          <text x="100%" y="0" dy="-4" textAnchor="end" fontSize="10" fill={T3} fontFamily="Geist Mono">
            {RUNWAY_MONTHS} mo
          </text>
        }
      />
    </FinanceCard>
  );
}

/** Upcoming bills with a total. */
export function PaymentsCard({ index }: Readonly<{ index: number }>) {
  const { data, money } = useFinance();
  const sum = data.payments.reduce((a, p) => a + p.amount, 0);
  return (
    <FinanceCard label="Upcoming payments" className="h2 kpi" glass index={index} contentStyle={{ paddingBottom: 14 }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="cap">Next payments</div>
        <span className="mono muted">{money(sum)}</span>
      </div>
      <div style={{ marginTop: 10 }}>
        {data.payments.map((p, i) => (
          <div
            key={`${p.name}-${p.date}`}
            className="row"
            style={{ height: 34, borderTop: i ? "1px solid rgba(255,255,255,.08)" : undefined }}
          >
            <i
              style={{
                width: 24,
                height: 24,
                borderRadius: 8,
                background: "rgba(255,255,255,.1)",
                display: "grid",
                placeItems: "center",
                font: "600 11px Geist",
                fontStyle: "normal",
              }}
            >
              {p.name.charAt(0)}
            </i>
            <span
              style={{
                flex: 1,
                fontSize: 13,
                fontWeight: 600,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {p.name}
            </span>
            <span className="muted mono" style={{ fontSize: 11.5 }}>
              {p.date}
            </span>
            <span className="mono" style={{ width: 62, textAlign: "right", fontSize: 13 }}>
              {money(p.amount)}
            </span>
          </div>
        ))}
      </div>
    </FinanceCard>
  );
}

/** Savings goals as tick-mark progress bars. */
export function GoalsCard({ index }: Readonly<{ index: number }>) {
  const { data, money, period, currency } = useFinance();
  return (
    <FinanceCard label="Goals" className="h2 kpi" glass index={index}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="cap">Goals</div>
        <span className="muted">{data.goals.length} active</span>
      </div>
      {data.goals.map((g, k) => (
        <div key={g.name} style={{ marginTop: k ? 14 : 16 }}>
          <div className="row" style={{ justifyContent: "space-between", fontSize: 13, fontWeight: 600 }}>
            <span>{g.name}</span>
            <span className="mono" style={{ fontWeight: 500 }}>
              {Math.round(g.progress * 100)}%<span className="muted"> of {money(g.target, { compact: true })}</span>
            </span>
          </div>
          <TickBar
            key={`${period}-${currency.code}`}
            fraction={g.progress}
            count={40}
            height={12}
            major={8}
            ticks={[0, 4, 12]}
            animate="fade"
            delay={300 + k * 150}
            style={{ marginTop: 8, display: "block" }}
          />
        </div>
      ))}
    </FinanceCard>
  );
}
