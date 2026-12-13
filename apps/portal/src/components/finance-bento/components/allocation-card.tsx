"use client";

import { useFinance } from "../context";
import { ASSET_COLOR, polar, T2, T3, total, type Asset } from "../lib";
import { FinanceCard } from "./primitives";

const TICKS = 56;

/** Half gauge of tick marks split into stocks, crypto and fiat, with the invested share in the middle. */
export function AllocationCard({ index }: Readonly<{ index: number }>) {
  const { latest: p, money, period, currency } = useFinance();
  const t = total(p) || 1;
  const fr = { stocks: p.stocks / t, crypto: p.crypto / t, fiat: p.fiat / t };
  const invested = Math.round((fr.stocks + fr.crypto) * 100);
  const rows: [string, number, number, Asset][] = [
    ["Stocks", fr.stocks, p.stocks, "stocks"],
    ["Crypto", fr.crypto, p.crypto, "crypto"],
    ["Fiat", fr.fiat, p.fiat, "fiat"],
  ];

  return (
    <FinanceCard label="Allocation" className="h1 c-alloc" gradient="graph" index={index}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="ttl">Allocation</div>
        <span className="chip" style={{ background: "rgba(255,255,255,.12)" }}>
          Target 60/40
        </span>
      </div>
      <svg
        width="300"
        height="168"
        viewBox="-150 -150 300 168"
        style={{ position: "absolute", left: "50%", marginLeft: -150, top: 70 }}
        aria-hidden="true"
      >
        {/* keyed so the ticks fade in again whenever the figures change */}
        <g key={`${period}-${currency.code}`}>
          {Array.from({ length: TICKS + 1 }, (_, i) => {
            const f = i / TICKS,
              a = 180 + f * 180;
            const isCrypto = f <= fr.stocks + fr.crypto;
            let cls: Asset = isCrypto ? "crypto" : "fiat";
            if (f <= fr.stocks) cls = "stocks";
            const [x1, y1] = polar(136, a),
              [x2, y2] = polar(i % 7 === 0 ? 112 : 118, a);
            return (
              <line
                key={i}
                x1={x1.toFixed(1)}
                y1={y1.toFixed(1)}
                x2={x2.toFixed(1)}
                y2={y2.toFixed(1)}
                stroke={ASSET_COLOR[cls]}
                strokeOpacity={cls === "fiat" ? 0.35 : 1}
                strokeWidth="3.2"
                strokeLinecap="round"
                style={{ opacity: 0, animation: `fpb-fade .4s ${i * 12}ms forwards` }}
              />
            );
          })}
        </g>
        <text
          y="-22"
          textAnchor="middle"
          fontFamily="Geist"
          fontWeight="200"
          fontSize="52"
          fill="#fff"
          letterSpacing="-2"
        >
          {invested}
          <tspan fontSize="17" dy="-24" fill={T2}>
            %
          </tspan>
        </text>
        <text y="0" textAnchor="middle" fontSize="12" fontWeight="500" fill={T3} fontFamily="Geist">
          invested
        </text>
      </svg>
      <div style={{ position: "absolute", left: 24, right: 24, bottom: 20 }}>
        {rows.map(([k, f, v, c], i) => (
          <div
            key={k}
            className="row"
            style={{ height: 30, borderTop: i ? "1px solid rgba(255,255,255,.1)" : undefined }}
          >
            <i style={{ width: 8, height: 8, borderRadius: "50%", background: ASSET_COLOR[c] }} />
            <span style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>{k}</span>
            <span className="mono muted" style={{ width: 44, textAlign: "right" }}>
              {Math.round(f * 100)}%
            </span>
            <span className="mono" style={{ width: 76, textAlign: "right", fontSize: 13 }}>
              {money(v)}
            </span>
          </div>
        ))}
      </div>
    </FinanceCard>
  );
}
