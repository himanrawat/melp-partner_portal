"use client";

import { useElementSize, useMounted } from "../../shared/hooks";
import { useFinance } from "../context";
import { ACCENT, T3 } from "../lib";
import { FinanceCard, Tween } from "./primitives";

const CHART_H = 160,
  PAD_B = 18,
  BAR_W = 22;
/* Tooltip split of each day's volume into bought and sold. */
const BOUGHT_SHARE = 0.64;

/** Stocks total and a capsule column per weekday; today is lit. */
export function StocksCard({ index }: Readonly<{ index: number }>) {
  const { data, latest, money, period, currency } = useFinance();
  const [ref, { width }] = useElementSize<HTMLElement>();
  const W = width - 36;
  return (
    <FinanceCard label="Stocks" className="h3 c-stocks" gradient="green" index={index} cardRef={ref}>
      <div className="ttl">Stocks</div>
      <div style={{ marginTop: 14 }}>
        <Tween value={latest.stocks} format={(x) => money(x)} className="big" style={{ fontSize: 34 }} />
      </div>
      <div className="row" style={{ marginTop: 6, gap: 8 }}>
        <span className="delta">{data.summary?.stocksWeek ?? "↑ 1.8%"}</span>
        <span className="muted">this week</span>
      </div>
      {W > 0 && <Columns key={`${period}-${currency.code}`} width={W} />}
    </FinanceCard>
  );
}

function Columns({ width: W }: Readonly<{ width: number }>) {
  const { data, money, tip } = useFinance();
  const grown = useMounted();
  const { days, values } = data.stocks;
  const max = Math.max(5, Math.ceil(Math.max(...values, 0)));
  const gap = (W - 24 - BAR_W * values.length) / Math.max(1, values.length - 1);
  const Y = (x: number) => (CHART_H - PAD_B) * (1 - x / max);
  const labels = [0, Math.round(max / 2 / 2) * 2, Math.floor((max - 1) / 2) * 2].filter(
    (v, i, a) => a.indexOf(v) === i,
  );
  return (
    <svg width={W} height={CHART_H} style={{ position: "absolute", left: 18, bottom: 14 }} aria-hidden="true">
      {labels.map((t) => (
        <text key={t} x="0" y={Y(t) + 3.5} fontSize="9.5" fill={T3} fontFamily="Geist Mono">
          {t}K
        </text>
      ))}
      {values.map((x, i) => {
        const left = 24 + i * (BAR_W + gap);
        const today = i === values.length - 1;
        const day = days[i] ?? "";
        return (
          <g key={day || i}>
            <rect
              x={left}
              y={Y(max)}
              width={BAR_W}
              height={CHART_H - PAD_B - Y(max)}
              rx={BAR_W / 2}
              fill="rgba(0,0,0,.28)"
            />
            <rect
              x={left}
              y={grown ? Y(x) : CHART_H - PAD_B}
              width={BAR_W}
              height={grown ? CHART_H - PAD_B - Y(x) : 0}
              rx={BAR_W / 2}
              fill={today ? ACCENT : "#fff"}
              style={{ transition: `y .8s var(--ease) ${i * 70}ms, height .8s var(--ease) ${i * 70}ms` }}
            />
            <text
              x={left + BAR_W / 2}
              y={CHART_H - 3}
              textAnchor="middle"
              fontSize="10"
              fill={today ? "#fff" : T3}
              fontFamily="Geist Mono"
            >
              {day}
            </text>
            <rect
              x={left - 4}
              y="0"
              width={BAR_W + 8}
              height={CHART_H}
              fill="transparent"
              onPointerMove={(e) =>
                tip.show(e.clientX, e.clientY, `${day} · trading volume`, [
                  ["Bought", money(x * 1000 * BOUGHT_SHARE), "#fff"],
                  ["Sold", money(x * 1000 * (1 - BOUGHT_SHARE))],
                ])
              }
              onPointerLeave={() => tip.hide()}
            />
          </g>
        );
      })}
    </svg>
  );
}
