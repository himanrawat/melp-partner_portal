"use client";

import { useId, useState, type PointerEvent } from "react";
import { useMounted } from "../../shared/hooks";
import { EASE, smoothPath } from "../lib";
import type { Fmt } from "../types";
import { Pills, Tile } from "./tile";

type Range = "1W" | "1M" | "1Y";
const W = 640;
const H = 220;
const AXIS: Record<Range, string[]> = {
  "1Y": ["Nov", "Jan", "Mar", "May", "Jul", "Sep", "Now"],
  "1M": ["4w", "3w", "2w", "1w", "Now"],
  "1W": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Now"],
};

/** Portfolio line against a dashed benchmark, with a range switch and hover readout. */
export function ChartTile({
  history,
  benchmark,
  fmt,
  accent,
  reduced,
}: Readonly<{ history: readonly number[]; benchmark: readonly number[]; fmt: Fmt; accent: string; reduced: boolean }>) {
  const uid = useId().replaceAll(":", "");
  const [range, setRange] = useState<Range>("1Y");
  const [hover, setHover] = useState<number | null>(null);
  const mounted = useMounted();
  const take = { "1W": 8, "1M": 31, "1Y": history.length }[range];
  const step = range === "1Y" ? 7 : 1;
  const pick = (arr: readonly number[]) =>
    arr.slice(-take).filter((_, i, all) => i % step === 0 || i === all.length - 1);
  const a = pick(history);
  const b = pick(benchmark);
  if (a.length < 2 || b.length < 2) return null;
  const lo = Math.min(...a, ...b);
  const hi = Math.max(...a, ...b);
  const y = (v: number) => H - 16 - ((v - lo) / (hi - lo || 1)) * (H - 40);
  const pa = a.map((v, i) => [(i / (a.length - 1)) * W, y(v)] as const);
  const pb = b.map((v, i) => [(i / (b.length - 1)) * W, y(v)] as const);
  const la = smoothPath(pa);
  const lb = smoothPath(pb);
  const idx = Math.min(hover ?? a.length - 1, a.length - 1);
  const aLast = a.at(-1)!,
    bLast = b.at(-1)!;
  const lead = (aLast / a[0]! - 1 - (bLast / b[0]! - 1)) * 100;
  const pA = pa[idx]!,
    pB = pb[Math.min(idx, pb.length - 1)]!;

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(Math.max(0, Math.min(a.length - 1, Math.round(((e.clientX - r.left) / r.width) * (a.length - 1)))));
  };
  const left = `${(pA[0] / W) * 100}%`;

  return (
    <Tile
      title="Portfolio vs ETH"
      className="sm:col-span-2 lg:col-span-2 lg:col-start-1 lg:row-span-2 lg:row-start-2"
      action={<Pills label="Chart range" value={range} options={["1W", "1M", "1Y"]} onChange={setRange} />}
    >
      <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
        <div>
          <p className="flex items-center gap-2 text-[12px] text-muted-foreground">
            <span className="h-0.75 w-4 rounded-full" style={{ background: accent }} aria-hidden />
            <span>Portfolio</span>
          </p>
          <p className="mt-1 font-mono text-[22px] font-semibold tabular-nums">{fmt.usd(a[idx]!)}</p>
        </div>
        <div>
          <p className="flex items-center gap-2 text-[12px] text-muted-foreground">
            <span className="h-0 w-4 border-t-2 border-dashed border-muted-foreground" aria-hidden />
            <span>Holding ETH only</span>
          </p>
          <p className="mt-1 font-mono text-[22px] font-semibold text-muted-foreground tabular-nums">
            {fmt.usd(b[Math.min(idx, b.length - 1)]!)}
          </p>
        </div>
        <span
          className="ml-auto rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums"
          style={{ background: `color-mix(in oklch, ${accent} 18%, transparent)`, color: accent }}
        >
          {lead >= 0 ? "+" : "−"}
          {Math.abs(lead).toFixed(1)}% vs ETH
        </span>
      </div>

      <div
        className="relative mt-4 flex-1 touch-pan-y"
        style={{ minHeight: 220 }}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`Portfolio ${fmt.usd(aLast)} versus ETH-only ${fmt.usd(bLast)} over ${range}`}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          aria-hidden
        >
          <defs>
            <linearGradient id={`${uid}-f`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" style={{ stopColor: accent, stopOpacity: 0.28 }} />
              <stop offset="1" style={{ stopColor: accent, stopOpacity: 0 }} />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={f}
              x1={0}
              x2={W}
              y1={H * f}
              y2={H * f}
              vectorEffect="non-scaling-stroke"
              strokeDasharray="1 5"
              style={{ stroke: "var(--border)" }}
            />
          ))}
          <path
            d={`${la} L ${W} ${H} L 0 ${H} Z`}
            fill={`url(#${uid}-f)`}
            style={{ opacity: mounted ? 1 : 0, transition: "opacity 900ms ease 400ms" }}
          />
          <path
            d={lb}
            fill="none"
            strokeWidth={1.5}
            strokeDasharray="4 5"
            vectorEffect="non-scaling-stroke"
            style={{ stroke: "var(--muted-foreground)" }}
          />
          <path
            key={range}
            d={la}
            fill="none"
            strokeWidth={2.5}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            pathLength={1}
            style={{
              stroke: accent,
              strokeDasharray: 1,
              strokeDashoffset: mounted || reduced ? 0 : 1,
              transition: reduced ? "none" : `stroke-dashoffset 1300ms ${EASE}`,
            }}
          />
        </svg>
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 w-px -translate-x-1/2 bg-border"
          style={{ left, opacity: hover !== null ? 1 : 0 }}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-card"
          style={{ left, top: `${(pA[1] / H) * 100}%`, background: accent }}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-muted-foreground"
          style={{ left, top: `${(pB[1] / H) * 100}%`, opacity: hover !== null ? 1 : 0 }}
        />
      </div>
      <div className="mt-3 flex justify-between font-mono text-[11px] text-muted-foreground" aria-hidden>
        {AXIS[range].map((l) => (
          <span key={l}>{l}</span>
        ))}
      </div>
    </Tile>
  );
}
