"use client";

import { useId } from "react";
import { useMounted } from "../../shared/hooks";
import { useFinance } from "../context";
import { ACCENT, smoothPath, T3 } from "../lib";
import { FinanceCard, Tween } from "./primitives";

const SHADES = [0.95, 0.6, 0.32];

/** Seven-day close line with a soft wash; the end dot is lit when the week closed up. */
function Sparkline({ ohlc }: Readonly<{ ohlc: readonly number[][] }>) {
  const gid = useId().replaceAll(":", "");
  const closes = ohlc.map((x) => x[3] ?? 0);
  if (closes.length < 2) return null;
  const W = 96,
    H = 30;
  const lo = Math.min(...closes),
    hi = Math.max(...closes),
    pad = (hi - lo) * 0.15 || 1;
  const Y = (v: number) => H - 3 - ((v - lo + pad) / (hi - lo + 2 * pad)) * (H - 6);
  const P = closes.map((v, i) => [2 + (i / (closes.length - 1)) * (W - 6), Y(v)] as [number, number]);
  const first = P[0]!,
    end = P.at(-1)!;
  const up = closes.at(-1)! >= closes[0]!;
  const line = smoothPath(P);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".16" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line}L${end[0]},${H}L${first[0]},${H}Z`} fill={`url(#${gid})`} />
      <path d={line} fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={end[0]} cy={end[1]} r="3" fill={up ? ACCENT : "#fff"} stroke="rgba(0,0,0,.35)" strokeWidth="1" />
    </svg>
  );
}

/** Crypto total, a thin split bar, and each asset with its sparkline. */
export function CryptoCard({ index }: Readonly<{ index: number }>) {
  const { data, latest, money, period, currency } = useFinance();
  const v = latest.crypto;
  return (
    <FinanceCard label="Crypto" className="h3 c-crypto" gradient="copper" index={index}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="ttl">Crypto</div>
        <span className="muted">7 days</span>
      </div>
      <div className="row" style={{ marginTop: 14, alignItems: "flex-end", justifyContent: "space-between" }}>
        <Tween value={v} format={(x) => money(x)} className="big" />
        <span style={{ paddingBottom: 4 }}>
          <span className="delta">{data.summary?.crypto24h ?? "↑ 2.4%"}</span>
          <span className="muted"> 24h</span>
        </span>
      </div>
      <SplitBar key={`${period}-${currency.code}`} assets={data.crypto} />
      <div style={{ position: "absolute", left: 24, right: 24, bottom: 14 }}>
        {data.crypto.map((a, i) => (
          <div
            key={a.symbol}
            className="row"
            style={{ height: 50, borderTop: i ? "1px solid rgba(255,255,255,.1)" : undefined }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>{a.name}</div>
              <div className="mono muted" style={{ fontSize: 11 }}>
                {a.symbol} · 7d
              </div>
            </div>
            <Sparkline ohlc={a.ohlc} />
            <div style={{ width: 80, textAlign: "right" }}>
              <div className="mono" style={{ fontSize: 13 }}>
                {money(v * a.share)}
              </div>
              <div className="mono" style={{ fontSize: 11, color: a.change.startsWith("+") ? ACCENT : T3 }}>
                {a.change}
              </div>
            </div>
          </div>
        ))}
      </div>
    </FinanceCard>
  );
}

/** One thin segmented bar shows the split, in tones of white. */
function SplitBar({ assets }: Readonly<{ assets: readonly { symbol: string; share: number }[] }>) {
  const grown = useMounted();
  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ display: "flex", gap: 3, height: 6 }}>
        {assets.map((a, i) => (
          <div
            key={a.symbol}
            style={{
              flex: `0 0 calc(${a.share * 100}% - 2px)`,
              borderRadius: 3,
              background: `rgba(255,255,255,${SHADES[i] ?? 0.32})`,
              transformOrigin: "left",
              transform: grown ? "scaleX(1)" : "scaleX(0)",
              transition: `transform .8s var(--ease) ${0.1 + i * 0.1}s`,
            }}
          />
        ))}
      </div>
      <div style={{ display: "flex", gap: 3, marginTop: 7 }}>
        {assets.map((a) => (
          <span
            key={a.symbol}
            className="mono muted"
            style={{ flex: `0 0 calc(${a.share * 100}% - 2px)`, fontSize: 11, whiteSpace: "nowrap" }}
          >
            {a.symbol} {Math.round(a.share * 100)}%
          </span>
        ))}
      </div>
    </div>
  );
}
