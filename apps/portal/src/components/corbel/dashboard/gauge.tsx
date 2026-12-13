"use client";

import { useEffect, useId, useRef, useState } from "react";
import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from "motion/react";
import { ArrowUp } from "lucide-react";
import { IN_OUT } from "../lib/motion";

export const TICKS = 31;
export const GAUGE_ARC = "M30 125 A90 90 0 0 1 210 125";
/* rounded so the server and the browser print the same attribute values */
const r2dp = (n: number) => Math.round(n * 100) / 100;
export const TICK_LINES = Array.from({ length: TICKS }, (_, i) => {
  const a = Math.PI - (i / (TICKS - 1)) * Math.PI;
  const r1 = 104,
    r2 = i % 5 === 0 ? 113 : 109;
  return {
    x1: r2dp(120 + r1 * Math.cos(a)),
    y1: r2dp(125 - r1 * Math.sin(a)),
    x2: r2dp(120 + r2 * Math.cos(a)),
    y2: r2dp(125 - r2 * Math.sin(a)),
  };
});

/**
 * One tweened value drives the arc, the knob, the ticks and the figure.
 * `score` is 0–100 along the arc; `format` turns it into the figure shown
 * (e.g. steps done), and without `scoreD` no change badge is drawn.
 */
export function Gauge({
  score,
  scoreD,
  label,
  unit = "of 100 points",
  format = (x) => String(Math.round(x)),
}: Readonly<{ score: number; scoreD?: number; label?: string; unit?: string; format?: (x: number) => string }>) {
  const id = useId().replaceAll(":", "");
  const reduce = useReducedMotion();
  const v = useMotionValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (reduce) {
      v.set(score);
      return;
    }
    const c = animate(v, score, { duration: 1.7, delay: first.current ? 0.45 : 0, ease: IN_OUT });
    first.current = false;
    return () => c.stop();
  }, [score, reduce, v]);
  const len = useTransform(v, (x) => x / 100);
  const kx = useTransform(v, (x) => 120 + 90 * Math.cos(Math.PI - (x / 100) * Math.PI));
  const ky = useTransform(v, (x) => 125 - 90 * Math.sin(Math.PI - (x / 100) * Math.PI));
  const txt = useTransform(v, format);
  const [lit, setLit] = useState(-1);
  useMotionValueEvent(v, "change", (x) => {
    const n = x > 0.5 ? Math.round((x / 100) * (TICKS - 1)) : -1;
    setLit((p) => (p === n ? p : n));
  });
  return (
    <div className="relative mx-auto mt-0.5 w-full max-w-72.5">
      <svg
        viewBox="0 0 240 136"
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label={label ?? `Sales score ${score} of 100`}
      >
        <defs>
          <linearGradient id={`${id}g`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" style={{ stopColor: "var(--cb-c2)" }} />
            <stop offset=".55" style={{ stopColor: "var(--cb-c1)" }} />
            <stop offset="1" style={{ stopColor: "var(--cb-c4)" }} />
          </linearGradient>
        </defs>
        <g>
          {TICK_LINES.map((t, i) => (
            <line
              key={`${t.x1}-${t.y1}`}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke="var(--cb-primary)"
              strokeWidth={2}
              strokeLinecap="round"
              style={{ opacity: i <= lit ? 0.85 : 0.14, transition: "opacity .25s" }}
            />
          ))}
        </g>
        <path d={GAUGE_ARC} fill="none" stroke="var(--cb-well)" strokeWidth={16} strokeLinecap="round" />
        <motion.path
          d={GAUGE_ARC}
          fill="none"
          stroke={`url(#${id}g)`}
          strokeWidth={16}
          strokeLinecap="round"
          style={{ pathLength: len }}
        />
        <motion.circle r={10} cx={kx} cy={ky} fill="var(--cb-surface)" stroke="var(--cb-primary)" strokeWidth={3} />
        <motion.circle r={4} cx={kx} cy={ky} fill="var(--cb-primary)" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 grid justify-items-center gap-0.5">
        <p className="flex items-center gap-1.5">
          <motion.b className="text-[34px] leading-none font-semibold tracking-[-0.035em]">{txt}</motion.b>
          {scoreD !== undefined && (
            <span className={`cb-delta ${scoreD < 0 ? "is-down" : ""}`}>
              <ArrowUp size={12} strokeWidth={2.4} aria-hidden="true" />
              {scoreD >= 0 ? "+" : "−"}
              {Math.abs(scoreD)}
            </span>
          )}
        </p>
        <small className="cb-faint text-xs">{unit}</small>
      </div>
    </div>
  );
}
