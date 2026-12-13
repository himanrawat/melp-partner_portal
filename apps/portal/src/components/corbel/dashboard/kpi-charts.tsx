"use client";

import { useId } from "react";
import { motion } from "motion/react";
import { MONTH, Scope, fillY, revenue } from "../data/dashboard";
import { BACK, EXPO, IN_OUT } from "../lib/motion";

export { ProgressRing as MiniRing } from "../../../component/dashboard/progress-ring";

export function MiniBars({ values, delay }: Readonly<{ values: readonly number[]; delay: number }>) {
  const max = Math.max(...values);
  return (
    <span className="flex h-10.5 items-stretch gap-1.25">
      {values.map((v, i) => (
        <span key={values.length - i} className="cb-well relative w-3.25 overflow-hidden rounded-[5px]">
          <motion.span
            className="absolute inset-0 rounded-[5px]"
            style={{ background: i === values.length - 1 ? "var(--cb-primary)" : "var(--cb-c2)" }}
            initial={{ y: "100%" }}
            animate={{ y: `${fillY(v * 0.92, max)}%` }}
            transition={{ duration: 1, ease: EXPO, delay: delay + i * 0.08 }}
          />
        </span>
      ))}
    </span>
  );
}

export function Spark({ scope, delay }: Readonly<{ scope: Scope; delay: number }>) {
  const id = useId().replaceAll(":", "");
  const r = revenue(scope, "cur");
  const pts = Array.from({ length: 8 }, (_, i) => r[(MONTH - 7 + i + 12) % 12] ?? 0);
  const lo = Math.min(...pts) * 0.9,
    hi = Math.max(...pts);
  const xy = pts.map((v, i) => [4 + i * (76 / 7), 34 - ((v - lo) / (hi - lo)) * 28] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const end = xy.at(-1) ?? [80, 20];
  return (
    <svg aria-hidden="true" viewBox="0 0 84 40" className="h-10 w-21 overflow-visible" key={scope}>
      <defs>
        <linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--cb-c1)", stopOpacity: 0.28 }} />
          <stop offset="1" style={{ stopColor: "var(--cb-c1)", stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <motion.path
        d={`${line} L80 40 L4 40 Z`}
        fill={`url(#${id}g)`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8, delay: delay + 0.6 }}
      />
      <motion.path
        d={line}
        fill="none"
        stroke="var(--cb-c1)"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.3, ease: IN_OUT, delay }}
      />
      <motion.circle
        cx={end[0]}
        cy={end[1]}
        r={3.2}
        fill="var(--cb-surface)"
        stroke="var(--cb-c1)"
        strokeWidth={2.2}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: 0.5, ease: BACK, delay: delay + 1.15 }}
      />
    </svg>
  );
}

export function Equaliser({ values, delay }: Readonly<{ values: readonly number[]; delay: number }>) {
  return (
    <span className="flex h-10.5 items-stretch gap-0.75">
      {values.map((v, i) => (
        <span key={values.length - i} className="cb-well relative w-1.25 overflow-hidden rounded-[3px]">
          <motion.span
            className="absolute inset-0 rounded-[3px]"
            style={{ background: i === values.length - 1 ? "var(--cb-primary)" : "var(--cb-c2)" }}
            initial={{ y: "100%" }}
            animate={{ y: `${fillY(v, 1)}%` }}
            transition={{ duration: 0.9, ease: EXPO, delay: delay + i * 0.04 }}
          />
        </span>
      ))}
    </span>
  );
}
