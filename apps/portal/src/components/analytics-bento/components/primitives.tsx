"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";
import { usePrefersReducedMotion } from "../../shared/hooks";
import { easeOutCubic, fmt } from "../lib/format";

/** Numeric style shared by every figure in the bento. */
export const monoStyle = (family: string): CSSProperties => ({
  fontFamily: family,
  fontVariantNumeric: "tabular-nums",
  letterSpacing: "-0.04em",
});

export function Card({ className = "", children, ...rest }: ComponentProps<"section">) {
  return (
    <section
      className={`relative min-w-0 overflow-hidden rounded-[28px] border border-border bg-card p-5 text-card-foreground shadow-sm sm:p-6 ${className}`}
      {...rest}
    >
      {children}
    </section>
  );
}

const Arrow = () => (
  <svg viewBox="0 0 12 12" className="size-2.75" aria-hidden="true">
    <path
      d="M6 10.5V1.5M2 5.5l4-4 4 4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export function Delta({ children, className = "" }: Readonly<{ children: ReactNode; className?: string }>) {
  return (
    <span
      className={`inline-flex items-center gap-0.75 font-semibold tracking-[-0.02em] text-emerald-600 dark:text-emerald-400 ${className}`}
    >
      <Arrow />
      {children}
    </span>
  );
}

export function LegendSwatch({ background, children }: Readonly<{ background: string; children: ReactNode }>) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <i className="h-0.5 w-3.5 rounded-sm" style={{ background }} />
      {children}
    </span>
  );
}

/** A number that counts from its previous value to the new one. */
export function CountUp({
  value,
  prefix = "",
  duration = 1100,
}: Readonly<{ value: number; prefix?: string; duration?: number }>) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  const reduce = usePrefersReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) {
      el.textContent = prefix + fmt(value);
      from.current = value;
      return;
    }
    const a = from.current;
    const t0 = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      const v = a + (value - a) * easeOutCubic(t);
      el.textContent = prefix + fmt(v);
      from.current = v;
      if (t < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [value, prefix, duration, reduce]);
  return <span ref={ref}>{prefix}0</span>;
}

/** Tabs with a sliding thumb under the selected item. */
export function Segmented({
  items,
  value,
  onChange,
  label,
}: Readonly<{ items: readonly string[]; value: number; onChange: (i: number) => void; label: string }>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [thumb, setThumb] = useState({ x: 0, w: 0 });
  useLayoutEffect(() => {
    const b = refs.current[value];
    if (b) setThumb({ x: b.offsetLeft, w: b.offsetWidth });
  }, [value, items]);
  return (
    <div
      role="tablist"
      aria-label={label}
      className="relative inline-grid h-7.5 auto-cols-fr grid-flow-col rounded-[10px] bg-muted p-0.5"
    >
      <div
        className="absolute top-0.5 bottom-0.5 rounded-lg bg-background shadow-sm ring-1 ring-border transition-[transform,width] duration-300 ease-[cubic-bezier(.2,.9,.25,1)]"
        style={{ width: thumb.w, transform: `translateX(${thumb.x - 2}px)`, left: 2 }}
      />
      {items.map((it, i) => (
        <button
          key={it}
          ref={(el) => {
            refs.current[i] = el;
          }}
          role="tab"
          type="button"
          aria-selected={i === value}
          onClick={() => onChange(i)}
          className={`relative z-10 rounded-lg px-3 text-xs font-medium tracking-[-0.01em] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring ${i === value ? "text-foreground" : "text-muted-foreground"}`}
        >
          {it}
        </button>
      ))}
    </div>
  );
}
