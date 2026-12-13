"use client";

import { useEffect, useId, useState, type PointerEvent } from "react";
import { useElementSize, usePrefersReducedMotion } from "../../shared/hooks";
import { fmt, smoothPath } from "../lib/format";
import type { ColorPair, Point } from "../types";
import { useTooltip } from "./tooltip";

/** Revenue line with a gradient stroke, soft area fill and a scrub-to-read tooltip. */
export function RevenueChart({
  series,
  caption,
  prefix,
  colors,
  mono,
}: Readonly<{ series: readonly Point[]; caption?: string; prefix: string; colors: ColorPair; mono: string }>) {
  const [ref, { width: W, height: H }] = useElementSize<HTMLDivElement>();
  const reduce = usePrefersReducedMotion();
  const tip = useTooltip();
  const [drawn, setDrawn] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const id = useId().replaceAll(":", "");
  useEffect(() => {
    if (!W) return;
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setDrawn(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [W]);

  const vals = series.map((s) => s.value);
  if (vals.length < 2) return null;
  const lo = Math.min(...vals),
    hi = Math.max(...vals),
    span = hi - lo || 1;
  const raw = span / 4,
    mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const mn = lo - span * 0.45,
    mx = hi + span * 0.08,
    top = 30,
    bot = 14;
  const Y = (v: number) => top + (1 - (v - mn) / (mx - mn)) * (H - top - bot);
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(v);
  const P = vals.map((v, i) => [14 + (i / (vals.length - 1)) * (W - 66), Y(v)] as [number, number]);
  const d = W ? smoothPath(P) : "";
  const first = P[0]!,
    last = P.at(-1)!;
  const decimals = step < 1000 ? 1 : 0;
  const compact = (v: number) => (v >= 1000 ? (v / 1000).toFixed(decimals) + "K" : String(v));
  const hp = hover !== null ? P[hover] : undefined;

  const move = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const i = Math.max(
      0,
      Math.min(vals.length - 1, Math.round(((e.clientX - r.left - 14) / (W - 66)) * (vals.length - 1))),
    );
    const p = P[i]!;
    setHover(i);
    tip.show(r.left + p[0], r.top + p[1], {
      title: series[i]!.label,
      rows: [{ label: "Revenue", value: prefix + fmt(vals[i]!), color: colors[1] }],
    });
  };

  return (
    <div
      ref={ref}
      className="relative min-h-32.5 flex-1 overflow-hidden rounded-[18px] border border-border bg-muted/40 dark:bg-muted/30"
    >
      {caption && (
        <div className="pointer-events-none absolute top-2.5 left-3 text-[11px] tracking-[-0.01em] text-muted-foreground">
          {caption}
        </div>
      )}
      {W > 0 && (
        <svg
          width={W}
          height={H}
          className="block"
          role="img"
          aria-label={`${caption ?? "Revenue"}: from ${prefix}${fmt(vals[0]!)} to ${prefix}${fmt(vals.at(-1)!)}`}
        >
          <defs>
            <linearGradient id={`${id}l`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" style={{ stopColor: colors[0] }} />
              <stop offset="1" style={{ stopColor: colors[1] }} />
            </linearGradient>
            <linearGradient id={`${id}a`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" style={{ stopColor: colors[1], stopOpacity: 0.18 }} />
              <stop offset="1" style={{ stopColor: colors[1], stopOpacity: 0 }} />
            </linearGradient>
            <linearGradient id={`${id}m`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity="0.2" />
              <stop offset="1" stopColor="#fff" stopOpacity="1" />
            </linearGradient>
            <mask id={`${id}k`}>
              <rect width={W} height={H} fill={`url(#${id}m)`} />
            </mask>
          </defs>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={0} x2={W} y1={Y(v)} y2={Y(v)} className="stroke-border" strokeWidth={1} />
              <text
                x={W - 10}
                y={Y(v) - 5}
                textAnchor="end"
                fontSize={10}
                className="fill-muted-foreground"
                style={{ fontFamily: mono }}
              >
                {compact(v)}
              </text>
            </g>
          ))}
          <path d={`${d}L${last[0]},${H}L${first[0]},${H}Z`} fill={`url(#${id}a)`} mask={`url(#${id}k)`} />
          <path
            d={d}
            pathLength={1}
            fill="none"
            stroke={`url(#${id}l)`}
            strokeWidth={2.5}
            strokeLinecap="round"
            style={{
              strokeDasharray: 1,
              strokeDashoffset: drawn || reduce ? 0 : 1,
              transition: reduce ? "none" : "stroke-dashoffset 1.4s cubic-bezier(.3,.8,.2,1) .2s",
            }}
          />
          <circle
            cx={last[0]}
            cy={last[1]}
            r={4.5}
            style={{ fill: colors[1] }}
            className="stroke-card"
            strokeWidth={2}
          />
          {hp && (
            <>
              <line x1={hp[0]} x2={hp[0]} y1={0} y2={H} className="stroke-muted-foreground/50" strokeWidth={1} />
              <circle
                cx={hp[0]}
                cy={hp[1]}
                r={4.5}
                style={{ fill: colors[1] }}
                className="stroke-card"
                strokeWidth={2}
              />
            </>
          )}
          <rect
            width={W}
            height={H}
            fill="transparent"
            onPointerMove={move}
            onPointerLeave={() => {
              setHover(null);
              tip.hide();
            }}
          />
        </svg>
      )}
    </div>
  );
}
