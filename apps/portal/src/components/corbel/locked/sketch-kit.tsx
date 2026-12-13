"use client";

import { type CSSProperties, type ReactNode } from "react";

export function Blk({ children, className = "" }: Readonly<{ children?: ReactNode; className?: string }>) {
  return (
    <div
      className={`relative min-w-0 rounded-2xl bg-(--cb-glass-2) shadow-[inset_0_0_0_1px_var(--cb-line)] ${className}`}
    >
      {children}
    </div>
  );
}
export function Bone({ className = "" }: Readonly<{ className?: string }>) {
  return <span className={`block rounded-full bg-(--cb-line-2) ${className}`} />;
}
/** A darker bone for a figure. */
export const VAL = "bg-[color-mix(in_srgb,var(--cb-text)_42%,transparent)]";
export const INK = "bg-[var(--cb-pill)]";
export const HUES = [210, 35, 190, 120, 45, 330, 160, 12];
export const hue = (h: number) => ({ ["--h" as string]: String(h) }) as CSSProperties;

export function SkPills({
  n,
  first = 48,
  w = 64,
  hideFrom = 99,
}: Readonly<{ n: number; first?: number; w?: number; hideFrom?: number }>) {
  return (
    <span className="flex gap-1 rounded-full bg-(--cb-glass-2) p-1 shadow-[inset_0_0_0_1px_var(--cb-line)]">
      {Array.from({ length: n }, (_, i) => (
        <span
          key={i}
          className={`h-6 rounded-full ${i === 0 ? INK : "bg-(--cb-line)"} ${i >= hideFrom ? "hidden sm:block" : ""}`}
          style={{ width: i === 0 ? first : w }}
        />
      ))}
    </span>
  );
}

export function SkStats({ meter = false }: Readonly<{ meter?: boolean }>) {
  return (
    <Blk className="grid grid-cols-2 sm:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className={`grid gap-2 p-3 ${i % 2 ? "border-l border-(--cb-line)" : ""} ${i > 1 ? "border-t border-(--cb-line) sm:border-t-0" : ""} ${i === 2 ? "sm:border-l" : ""}`}
        >
          <Bone className="h-2 w-3/5" />
          <Bone className={`h-4 w-2/5 ${VAL}`} />
          {meter && i === 3 ? (
            <span className="cb-well h-1.5 overflow-hidden rounded-full">
              <span className="block h-full w-[62%] rounded-full bg-(--cb-c1)" />
            </span>
          ) : (
            <Bone className="h-1.5 w-4/5" />
          )}
        </div>
      ))}
    </Blk>
  );
}

export function SkSearch({ className = "" }: Readonly<{ className?: string }>) {
  return (
    <span
      className={`flex h-9 items-center gap-2 rounded-full bg-(--cb-glass-2) px-3 shadow-[inset_0_0_0_1px_var(--cb-line-2)] ${className}`}
    >
      <span className="h-3.5 w-3.5 flex-none rounded-full shadow-[inset_0_0_0_1.5px_var(--cb-line-2)]" />
      <Bone className="h-2 flex-1" />
    </span>
  );
}

export function Ring({ v }: Readonly<{ v: number }>) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 flex-none -rotate-90">
      <circle cx="12" cy="12" r="9" fill="none" strokeWidth="3.5" style={{ stroke: "var(--cb-line)" }} />
      <circle
        cx="12"
        cy="12"
        r="9"
        fill="none"
        strokeWidth="3.5"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray={`${v} 100`}
        style={{ stroke: "var(--cb-c1)" }}
      />
    </svg>
  );
}

export function Stars({ n }: Readonly<{ n: number }>) {
  return (
    <span className="flex gap-1">
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6">
          <path
            d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"
            strokeWidth="1.6"
            strokeLinejoin="round"
            style={{
              fill: i < n ? "var(--cb-c5)" : "transparent",
              stroke: i < n ? "var(--cb-c5)" : "var(--cb-line-2)",
            }}
          />
        </svg>
      ))}
    </span>
  );
}
