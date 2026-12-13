"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import { useElementSize, useMediaQuery } from "../../shared/hooks";
import { useFinance } from "../context";
import { ACCENT, easeOutCubic, GRADIENT, type GradientName } from "../lib";

/** One bento card: gradient (or glass / none) background, content layer and inner rim. */
export function FinanceCard({
  label,
  className,
  gradient,
  glass = false,
  index,
  contentStyle,
  children,
  cardRef,
}: Readonly<{
  label: string;
  className: string;
  gradient?: GradientName;
  glass?: boolean;
  index: number;
  contentStyle?: CSSProperties;
  children: ReactNode;
  cardRef?: Ref<HTMLElement>;
}>) {
  const g = gradient ? GRADIENT[gradient] : null;
  return (
    <section
      ref={cardRef}
      className={`card ${glass ? "glass" : ""} ${className}`}
      aria-label={label}
      style={{ transitionDelay: `${index * 60}ms` }}
    >
      {g && (
        <>
          <div
            className="g"
            style={{ background: `linear-gradient(180deg,${g.top} 0%,${g.base} 36%,${g.base} 74%,${g.bottom} 100%)` }}
          />
          <div className="core" style={{ background: g.core }} />
        </>
      )}
      <div className="in-c" style={contentStyle}>
        {children}
      </div>
      {!glass && <div className="rim" />}
    </section>
  );
}

/** Runs t from 0 to 1 over `duration` each time `restartKey` changes (instantly with reduced motion). */
export function useProgress(restartKey: unknown, duration: number): number {
  const { reduce } = useFinance();
  const [t, setT] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      const p = reduce ? 1 : Math.min(1, (now - t0) / duration);
      setT(p);
      if (p < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [restartKey, duration, reduce]);
  return t;
}

/** A number that tweens from its last value; re-formats when the currency changes. */
export function Tween({
  value,
  format,
  className,
  style,
  duration = 900,
}: Readonly<{
  value: number;
  format: (v: number) => string;
  className?: string;
  style?: CSSProperties;
  duration?: number;
}>) {
  const { reduce, currency } = useFinance();
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  const formatRef = useRef(format);
  useEffect(() => {
    formatRef.current = format;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const a = from.current,
      t0 = performance.now();
    from.current = value;
    let raf = 0;
    const frame = (now: number) => {
      const t = reduce ? 1 : Math.min(1, (now - t0) / duration);
      el.textContent = formatRef.current(a + (value - a) * easeOutCubic(t));
      if (t < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [value, currency, reduce, duration]);
  return <span ref={ref} className={className} style={style} />;
}

/* 5×7 dot-matrix glyphs for the net-worth figure. */
const GLYPHS: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  $: ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "€": ["00111", "01000", "11110", "01000", "11110", "01000", "00111"],
  ",": ["0", "0", "0", "0", "0", "1", "1"],
  " ": ["00", "00", "00", "00", "00", "00", "00"],
};
const DOT_COLS = 48;

/** A currency figure drawn on a dot grid that counts up to `value`. */
export function DotNumber({ value }: Readonly<{ value: number }>) {
  const { reduce, currency } = useFinance();
  const small = useMediaQuery("(max-width: 519px)");
  const pitch = small ? 5.4 : 7;
  const [shown, setShown] = useState(0);
  const cur = useRef(0);
  useEffect(() => {
    const a = cur.current,
      t0 = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const t = reduce ? 1 : Math.min(1, (now - t0) / 900);
      cur.current = a + (value - a) * easeOutCubic(t);
      setShown(cur.current);
      if (t < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);

  const text = currency.symbol + Math.round(shown * currency.rate).toLocaleString("en-US");
  const { on, used } = useMemo(() => {
    const lit = new Set<number>();
    let x = 0;
    for (const ch of text) {
      const g = GLYPHS[ch] ?? GLYPHS[" "]!;
      const w = g[0]!.length;
      for (let r = 0; r < 7; r++) for (let k = 0; k < w; k++) if (g[r]![k] === "1") lit.add((x + k) * 8 + r);
      x += w + 1;
    }
    return { on: lit, used: Math.max(1, x - 1) };
  }, [text]);

  const cells = [];
  for (let c = 0; c < DOT_COLS; c++) {
    for (let r = 0; r < 7; r++) {
      const lit = on.has(c * 8 + r);
      cells.push(
        <circle
          key={c * 8 + r}
          cx={c * pitch + pitch / 2}
          cy={r * pitch + pitch / 2}
          r={pitch * 0.36}
          fill="#fff"
          opacity={lit ? 1 : Number(c < used) * 0.08}
          style={{ transitionDelay: `${c * 7}ms`, transform: lit ? "none" : "scale(.55)" }}
        />,
      );
    }
  }
  return (
    <svg
      className="dots"
      aria-hidden="true"
      width={used * pitch}
      height={7 * pitch}
      viewBox={`0 0 ${used * pitch} ${7 * pitch}`}
    >
      {cells}
    </svg>
  );
}

/** A row of tick marks lit up to `fraction`, used for runway and goal progress. */
/** `ticks`: top of a major tick, top of a minor tick, and the bottom of both. */
export function TickBar({
  fraction,
  count,
  height,
  major,
  ticks,
  animate,
  delay = 0,
  label,
  style,
}: Readonly<{
  fraction: number;
  count: number;
  height: number;
  major: number;
  ticks: [number, number, number];
  animate: "stroke" | "fade";
  delay?: number;
  label?: ReactNode;
  style?: CSSProperties;
}>) {
  const [ref, { width }] = useElementSize<SVGSVGElement>();
  const W = width || 220;
  return (
    <svg ref={ref} width="100%" height={height} style={style} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const x = 1 + (i * (W - 2)) / (count - 1);
        const lit = i / (count - 1) <= fraction;
        return (
          <line
            key={i}
            x1={x}
            x2={x}
            y1={i % major === 0 ? ticks[0] : ticks[1]}
            y2={ticks[2]}
            stroke={lit ? ACCENT : "rgba(255,255,255,.28)"}
            strokeWidth={1.6}
            strokeLinecap="round"
            style={
              animate === "stroke"
                ? { transition: `stroke .2s ${i * 14}ms` }
                : { opacity: 0, animation: `fpb-fade .3s ${delay + i * 12}ms forwards` }
            }
          />
        );
      })}
      {label}
    </svg>
  );
}

/** Pill switch used for the period and currency controls. */
export function Seg<T extends string>({
  items,
  value,
  onChange,
  label,
}: Readonly<{ items: readonly T[]; value: T; onChange: (v: T) => void; label: string }>) {
  return (
    <fieldset className="seg min-w-0">
      <legend className="sr-only">{label}</legend>
      {items.map((k) => (
        <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange(k)}>
          {k}
        </button>
      ))}
    </fieldset>
  );
}
