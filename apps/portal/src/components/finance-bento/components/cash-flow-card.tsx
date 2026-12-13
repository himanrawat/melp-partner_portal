"use client";

import { useState, type PointerEvent } from "react";
import { useElementSize } from "../../shared/hooks";
import { useFinance } from "../context";
import { ACCENT, easeOutCubic, HAIR, smoothPath, T3 } from "../lib";
import { FinanceCard, useProgress } from "./primitives";

const CHART_H = 246,
  LEFT = 44,
  LABEL_GAP = 16;
const SPENDING = "#FFD0E6";
const LINE_OPACITY = [1, 0.55, 0.3];

/** Mirrored waves: income above the month labels, spending below; prior years fade behind. */
export function CashFlowCard({ index }: Readonly<{ index: number }>) {
  const { data, money, currency, period, tip } = useFinance();
  const [ref, { width: W }] = useElementSize<HTMLElement>();
  const g = easeOutCubic(useProgress(`${period}-${currency.code}`, 1200));
  const [hover, setHover] = useState<number | null>(null);
  const { months, income, spending } = data.cashflow;
  const cur = { income: income[0] ?? [], spending: spending[0] ?? [] };
  const peak = Math.max(...income.flat(), ...spending.flat(), 1);
  const max = Math.max(2, Math.ceil(peak + 0.5));
  const grid = Array.from({ length: Math.floor((max - 1) / 2) + 1 }, (_, i) => i * 2);
  const avgNet = cur.income.reduce((s, v, i) => s + v - (cur.spending[i] ?? 0), 0) / Math.max(1, cur.income.length);

  const R = W - 36,
    mid = CHART_H / 2,
    amp = mid - LABEL_GAP - 8;
  const last = months.length - 1;
  const X = (i: number) => LEFT + (i / Math.max(1, last)) * (R - LEFT);
  const path = (arr: number[], dir: number) =>
    smoothPath(arr.map((v, i) => [X(i), mid + dir * (LABEL_GAP + (v / max) * amp * g)]));

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect(),
      z = r.width / W,
      x = (e.clientX - r.left) / z;
    const i = Math.max(0, Math.min(last, Math.round(((x - LEFT) / (R - LEFT)) * last)));
    const inc = cur.income[i] ?? 0,
      spn = cur.spending[i] ?? 0;
    setHover(i);
    tip.show(r.left + X(i) * z, r.top + (mid - LABEL_GAP - (inc / max) * amp) * z, months[i] ?? "", [
      ["Income", money(inc * 1000), "#fff"],
      ["Spending", money(spn * 1000), SPENDING],
      ["Saved", money((inc - spn) * 1000)],
    ]);
  };

  return (
    <FinanceCard label="Cash flow" className="h3 c-flow" gradient="pink" index={index} cardRef={ref}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <div className="ttl">Cash flow</div>
          <div className="muted" style={{ marginTop: 4 }}>
            Net{" "}
            <span className="mono" style={{ color: ACCENT }}>
              {avgNet >= 0 ? "+" : "−"}
              {money(Math.abs(avgNet) * 1000)}
            </span>{" "}
            a month
          </div>
        </div>
        <div className="legend" style={{ flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
          <span>
            <i style={{ background: "#fff" }} />
            Income
          </span>
          <span>
            <i style={{ background: SPENDING }} />
            Spending
          </span>
        </div>
      </div>
      {W > 0 && (
        <svg
          width={W}
          height={CHART_H}
          viewBox={`0 0 ${W} ${CHART_H}`}
          style={{ position: "absolute", left: 0, bottom: 12 }}
          aria-hidden="true"
        >
          {grid.map((v) => {
            const u = v / currency.rate,
              yT = mid - LABEL_GAP - (u / max) * amp,
              yB = mid + LABEL_GAP + (u / max) * amp;
            const label = v ? `${currency.symbol}${v}K` : "0";
            return (
              <g key={v}>
                <line x1={LEFT} x2={R} y1={yT} y2={yT} stroke={HAIR} />
                <line x1={LEFT} x2={R} y1={yB} y2={yB} stroke={HAIR} />
                <text x={LEFT - 12} y={yT + 3.5} textAnchor="end" fontSize="10" fill={T3} fontFamily="Geist Mono">
                  {label}
                </text>
                <text x={LEFT - 12} y={yB + 3.5} textAnchor="end" fontSize="10" fill={T3} fontFamily="Geist Mono">
                  {label}
                </text>
                <line x1={R + 8} x2={R + 14} y1={yT} y2={yT} stroke={T3} />
                <line x1={R + 8} x2={R + 14} y1={yB} y2={yB} stroke={T3} />
              </g>
            );
          })}
          {months.map((m, i) => (
            <text
              key={m}
              x={X(i)}
              y={mid + 4}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="500"
              fill="rgba(255,255,255,.75)"
              fontFamily="Geist Mono"
            >
              {m}
            </text>
          ))}
          {income
            .map((values, yearsAgo) => ({
              period: `year-offset-${yearsAgo}`,
              path: path(values, -1),
              opacity: LINE_OPACITY[yearsAgo] ?? 0.3,
              width: yearsAgo ? 1.6 : 2.4,
            }))
            .reverse()
            .map((line) => (
              <path
                key={line.period}
                d={line.path}
                fill="none"
                stroke="#fff"
                strokeOpacity={line.opacity}
                strokeWidth={line.width}
                strokeLinecap="round"
              />
            ))}
          {spending
            .map((values, yearsAgo) => ({
              period: `year-offset-${yearsAgo}`,
              path: path(values, 1),
              opacity: LINE_OPACITY[yearsAgo] ?? 0.3,
              width: yearsAgo ? 1.6 : 2.4,
            }))
            .reverse()
            .map((line) => (
              <path
                key={line.period}
                d={line.path}
                fill="none"
                stroke={SPENDING}
                strokeOpacity={line.opacity}
                strokeWidth={line.width}
                strokeLinecap="round"
              />
            ))}
          {hover !== null && (
            <line x1={X(hover)} x2={X(hover)} y1="10" y2={CHART_H - 10} stroke="#fff" strokeOpacity=".5" />
          )}
          <rect
            x={LEFT - 10}
            width={R - LEFT + 20}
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
