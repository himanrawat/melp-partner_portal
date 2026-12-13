"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useElementSize, usePrefersReducedMotion } from "../../shared/hooks";
import { easeOutCubic, fmt } from "../lib/format";
import { useTooltip } from "./tooltip";

type Geometry = { N: number; R: number; C: number };

/* A low-order Fourier fit keeps the lobes round and even. */
const normalise = (v: readonly number[]) => {
  const lo = Math.min(...v),
    hi = Math.max(...v);
  return v.map((x) => 0.42 + ((x - lo) / (hi - lo || 1)) * 0.58);
};
const fourier = (v: number[], N: number) => {
  const K = Math.min(5, Math.floor(N / 2));
  const co: [number, number][] = [];
  for (let k = 0; k <= K; k++) {
    let a = 0,
      b = 0;
    v.forEach((x, i) => {
      const th = (i / N) * Math.PI * 2;
      a += x * Math.cos(k * th);
      b += x * Math.sin(k * th);
    });
    co.push([(a * (k ? 2 : 1)) / N, (b * (k ? 2 : 1)) / N]);
  }
  return (th: number) => co.reduce((r, [a, b], k) => r + a * Math.cos(k * th) + b * Math.sin(k * th), 0);
};
const pointAt = (f: (t: number) => number, th: number, { R, C }: Geometry): [number, number] => {
  const v = Math.max(0.05, f(th)),
    a = -Math.PI / 2 + th;
  return [C + Math.cos(a) * (R * 0.2 + v * R * 0.8), C + Math.sin(a) * (R * 0.2 + v * R * 0.8)];
};
const shapePath = (v: readonly number[], g: Geometry) => {
  const f = fourier(normalise(v), g.N);
  let d = "";
  for (let j = 0; j <= 180; j++) {
    const p = pointAt(f, (j / 180) * Math.PI * 2, g);
    d += (j ? "L" : "M") + p[0].toFixed(2) + "," + p[1].toFixed(2);
  }
  return d + "Z";
};
const valuePoint = (v: readonly number[], i: number, g: Geometry) =>
  pointAt(fourier(normalise(v), g.N), (i / g.N) * Math.PI * 2, g);

/** Smooth seasonality radar that morphs between years. */
export function Radar({
  values,
  axis,
  year,
  color,
  prefix,
  mono,
}: Readonly<{
  values: readonly number[];
  axis: readonly string[];
  year: string;
  color: string;
  prefix: string;
  mono: string;
}>) {
  const [ref, { width }] = useElementSize<HTMLDivElement>();
  const reduce = usePrefersReducedMotion();
  const tip = useTooltip();
  const line = useRef<SVGPathElement>(null);
  const cur = useRef<number[] | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const N = values.length,
    S = Math.min(width, 420),
    R = S / 2 - 34,
    C = S / 2;
  const geo: Geometry = { N, R, C };
  const ang = (i: number) => -Math.PI / 2 + (i / N) * Math.PI * 2;

  useEffect(() => {
    if (!S) return;
    const g: Geometry = { N, R: S / 2 - 34, C: S / 2 };
    const from = cur.current ?? values.map(() => 1);
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = reduce ? 1 : easeOutCubic(Math.min(1, (now - t0) / 900));
      const next = from.map((v, i) => v + ((values[i] ?? v) - v) * t);
      cur.current = next;
      line.current?.setAttribute("d", shapePath(next, g));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [values, S, N, reduce]);

  const move = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const x = e.clientX - r.left - C,
      y = e.clientY - r.top - C;
    if (Math.hypot(x, y) < R * 0.2) {
      setHover(null);
      tip.hide();
      return;
    }
    let a = Math.atan2(y, x) + Math.PI / 2;
    if (a < 0) a += Math.PI * 2;
    const i = Math.round((a / (Math.PI * 2)) * N) % N;
    const p = valuePoint(values, i, geo);
    setHover(i);
    tip.show(r.left + p[0], r.top + p[1], {
      title: `${axis[i]} ${year}`,
      rows: [{ label: "Sales", value: prefix + fmt(values[i] ?? 0), color }],
    });
  };
  const hp = hover !== null ? valuePoint(values, hover, geo) : null;

  return (
    <div ref={ref} className="mx-auto mt-1.5 w-full max-w-105" style={{ height: S || 300 }}>
      {S > 0 && (
        <svg width={S} height={S} className="mx-auto block" role="img" aria-label={`Sales by month, ${year}`}>
          {[0.33, 0.66, 1].map((k) => (
            <circle key={k} cx={C} cy={C} r={R * k} fill="none" className="stroke-border" strokeWidth={1} />
          ))}
          {axis.map((m, i) => (
            <g key={m}>
              <line
                x1={C + Math.cos(ang(i)) * R * 0.2}
                y1={C + Math.sin(ang(i)) * R * 0.2}
                x2={C + Math.cos(ang(i)) * R}
                y2={C + Math.sin(ang(i)) * R}
                className="stroke-border"
                strokeWidth={1}
              />
              <text
                x={C + Math.cos(ang(i)) * (R + 18)}
                y={C + Math.sin(ang(i)) * (R + 18)}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={11}
                className="fill-muted-foreground"
                style={{ fontFamily: mono }}
              >
                {m}
              </text>
            </g>
          ))}
          <path ref={line} fill="none" strokeWidth={2.5} strokeLinejoin="round" style={{ stroke: color }} />
          <circle cx={C} cy={C} r={R * 0.2} className="fill-card stroke-border" strokeWidth={1} />
          <g
            transform={`translate(${C - 11} ${C - 11})`}
            fill="none"
            className="stroke-muted-foreground"
            strokeWidth={1.4}
            strokeLinejoin="round"
          >
            <path d="M11 1.5l8.5 5v9L11 20.5l-8.5-5v-9z M11 1.5v19 M2.5 6.5L19.5 15.5 M19.5 6.5L2.5 15.5" />
          </g>
          {hp && (
            <circle cx={hp[0]} cy={hp[1]} r={4.5} className="stroke-card" strokeWidth={2} style={{ fill: color }} />
          )}
          <rect
            width={S}
            height={S}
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
