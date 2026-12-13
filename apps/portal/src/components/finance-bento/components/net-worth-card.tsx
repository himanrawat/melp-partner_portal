"use client";

import { useId, useState, type PointerEvent } from "react";
import { useElementSize } from "../../shared/hooks";
import { useFinance } from "../context";
import { ASSET_COLOR, easeOutCubic, PERIOD_CHANGE, smoothPath, total } from "../lib";
import { DotNumber, FinanceCard, useProgress } from "./primitives";

const CHART_H = 226,
  TOP = 26,
  BOT = 26;

/** Net worth as a stream of the three asset classes, growing out from the centre line. */
export function NetWorthCard({ index }: Readonly<{ index: number }>) {
  const { series: D, latest, period, currency, money, tip } = useFinance();
  const [ref, { width: W }] = useElementSize<HTMLElement>();
  const uid = useId().replaceAll(":", "");
  const g = easeOutCubic(useProgress(`${period}-${currency.code}`, 1100));
  const [hover, setHover] = useState<number | null>(null);

  const first = D[0];
  const a = first ? total(first) : 0,
    b = total(latest);
  const up = b >= a;
  const n = D.length;
  const mid = TOP + (CHART_H - TOP - BOT) / 2,
    half = (CHART_H - TOP - BOT) / 2;
  const tots = D.map(total),
    mx = Math.max(...tots),
    mn = Math.min(...tots),
    floor = mn - (mx - mn) * 0.9;
  const scale = (p: (typeof D)[number]) => (((total(p) - floor) / (mx - floor || 1)) * half * 2) / (total(p) || 1);
  const X = (i: number) => -20 + (i / (n - 1)) * (W + 40);
  const lay = D.map((p) => {
    const q = (scale(p) * g) / 2,
      f = p.fiat * q,
      s = p.stocks * q,
      c = p.crypto * q;
    return { f, fs: f + s, fsc: f + s + c };
  });
  const band = (k: "f" | "fs" | "fsc") => {
    const T = D.map((_, i) => [X(i), mid - lay[i]![k]] as [number, number]);
    const B = D.map((_, i) => [X(i), mid + lay[i]![k]] as [number, number]).reverse();
    return smoothPath(T) + smoothPath(B, false) + "Z";
  };
  const marks = [
    { id: "early", index: Math.round((n - 1) * 0.18) },
    { id: "middle", index: Math.round((n - 1) * 0.55) },
    { id: "latest", index: n - 1 },
  ];

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect(),
      z = r.width / W,
      x = (e.clientX - r.left) / z;
    const i = Math.max(0, Math.min(n - 1, Math.round(((x + 20) / (W + 40)) * (n - 1))));
    const p = D[i]!;
    setHover(i);
    tip.show(r.left + X(i) * z, r.top + (mid - lay[i]!.fsc) * z, p.l, [
      ["Crypto", money(p.crypto), ASSET_COLOR.crypto],
      ["Stocks", money(p.stocks), ASSET_COLOR.stocks],
      ["Fiat", money(p.fiat), ASSET_COLOR.fiat],
      ["Total", money(total(p))],
    ]);
  };

  return (
    <FinanceCard label="Net worth" className="h1 c-nw" gradient="blue" index={index} cardRef={ref}>
      <div className="row hrow" style={{ justifyContent: "space-between" }}>
        <div className="ttl">Net worth</div>
        <div className="legend">
          <span>
            <i style={{ background: ASSET_COLOR.fiat }} />
            Fiat
          </span>
          <span>
            <i style={{ background: ASSET_COLOR.stocks }} />
            Stocks
          </span>
          <span>
            <i style={{ background: ASSET_COLOR.crypto }} />
            Crypto
          </span>
        </div>
      </div>
      <div className="row nrow" style={{ marginTop: 16, alignItems: "flex-end", gap: 16 }}>
        <DotNumber value={b} />
        <div style={{ paddingBottom: 6 }}>
          <div className="delta">{(up ? "↑ " : "↓ ") + Math.abs(((b - a) / (a || 1)) * 100).toFixed(1)}%</div>
          <div className="muted" style={{ marginTop: 3 }}>
            {(up ? "+" : "−") + money(Math.abs(b - a))} {PERIOD_CHANGE[period]}
          </div>
        </div>
      </div>
      {W > 0 && n > 1 && (
        <svg
          width={W}
          height={CHART_H}
          viewBox={`0 0 ${W} ${CHART_H}`}
          style={{ position: "absolute", left: 0, right: 0, bottom: 0, display: "block" }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`${uid}f`} x1="0" x2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset=".25" stopColor="#fff" stopOpacity="1" />
            </linearGradient>
            <mask id={`${uid}m`}>
              <rect width={W} height={CHART_H} fill={`url(#${uid}f)`} />
            </mask>
          </defs>
          <g mask={`url(#${uid}m)`}>
            <path d={band("fsc")} fill={ASSET_COLOR.crypto} opacity=".95" />
            <path d={band("fs")} fill={ASSET_COLOR.stocks} />
            <path d={band("f")} fill={ASSET_COLOR.fiat} opacity=".95" />
          </g>
          {marks.map(({ id, index: i }, k) => {
            const p = D[i];
            if (!p) return null;
            const x = Math.min(W - 36, Math.max(36, X(i)));
            return (
              <g key={id} style={{ opacity: g > 0.6 ? 1 : 0, transition: `opacity .4s ${k * 0.08}s` }}>
                <line x1={x} x2={x} y1={TOP - 4} y2={CHART_H - BOT + 4} stroke="rgba(0,0,0,.55)" strokeWidth="1.5" />
                <rect x={x - 34} y={TOP - 14} width="68" height="22" rx="11" fill="#000" />
                <text
                  x={x}
                  y={TOP + 1}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill="#fff"
                  fontFamily="Geist Mono"
                >
                  {money(total(p), { compact: true })}
                </text>
                <rect x={x - 30} y={CHART_H - BOT - 8} width="60" height="22" rx="11" fill="#000" />
                <text
                  x={x}
                  y={CHART_H - BOT + 7}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="500"
                  fill="rgba(255,255,255,.7)"
                  fontFamily="Geist Mono"
                >
                  {p.l}
                </text>
              </g>
            );
          })}
          {hover !== null && (
            <line x1={X(hover)} x2={X(hover)} y1={TOP} y2={CHART_H - BOT} stroke="#fff" strokeWidth="1.5" />
          )}
          <rect
            width={W}
            height={CHART_H}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => {
              setHover(null);
              tip.hide();
            }}
          />
        </svg>
      )}
    </FinanceCard>
  );
}
