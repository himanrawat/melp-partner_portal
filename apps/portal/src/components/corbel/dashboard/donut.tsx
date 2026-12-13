"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Count } from "../components/count";
import { Delta } from "../components/delta";
import { InfoDot } from "../components/info-dot";
import { Scope, visitSplit } from "../data/dashboard";
import { num } from "../lib/format";
import { useHasChanged } from "../lib/hooks";
import { IN_OUT } from "../lib/motion";

export const GAP = 1.4;
export function Donut({ scope }: Readonly<{ scope: Scope }>) {
  const v = visitSplit(scope);
  const [focus, setFocus] = useState(-1);
  /* the first paint plays the long intro; scope changes replay a short one */
  const first = !useHasChanged(scope);
  const segs = v.parts.reduce<{ start: number; len: number; label: string }[]>((out, p) => {
    const prev = out.at(-1);
    return [...out, { label: p.label, start: prev ? prev.start + prev.len : 0, len: (p.value / v.total) * 100 }];
  }, []);
  const big = v.parts.reduce((b, p, j) => (p.value > (v.parts[b]?.value ?? 0) ? j : b), 0);
  const k = focus < 0 ? big : focus;
  const p = v.parts[k];
  return (
    <>
      <header className="mb-3.5 flex min-h-8 items-center">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          {v.label} <InfoDot text="Visits this month and where they came from." />
        </h2>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_168px] items-center gap-4.5 max-sm:grid-cols-1">
        <div className="min-w-0">
          <p className="text-[26px] leading-[1.1] font-semibold tracking-tight">
            <Count value={v.total} format={num} duration={1.3} delay={first ? 0.8 : 0.1} />
          </p>
          <p className="cb-faint mt-1.5 flex items-center gap-1.5 text-[12.5px]">
            vs last month <Delta v={v.delta} />
          </p>
          <ul className="m-0 mt-3.5 grid list-none gap-0.5 p-0">
            {v.parts.map((part, i) => (
              <li key={part.label}>
                <button
                  type="button"
                  aria-pressed={focus === i}
                  aria-label={`${part.label}: ${num(part.value)} (${Math.round((part.value / v.total) * 100)}%)`}
                  onPointerEnter={() => setFocus(i)}
                  onPointerLeave={() => setFocus(-1)}
                  onFocus={() => setFocus(i)}
                  onBlur={() => setFocus(-1)}
                  onClick={() => setFocus((f) => (f === i ? -1 : i))}
                  className={`-ml-2 flex w-full items-center gap-2.25 rounded-[9px] px-2 py-1.5 transition-[background-color,opacity] duration-200 hover:bg-(--cb-well) ${focus >= 0 && focus !== i ? "opacity-40" : ""}`}
                >
                  <i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: `var(--cb-c${i + 1})` }} />
                  <motion.span
                    key={`${scope}-${part.label}`}
                    className="cb-muted flex-1 text-left text-[12.5px]"
                    initial={first ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, delay: 0.1 + i * 0.05 }}
                  >
                    {part.label}
                  </motion.span>
                  <b className="text-[12.5px] font-semibold">
                    <Count value={part.value} format={num} duration={1.1} delay={first ? 0.8 : 0.1} />
                  </b>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative aspect-square w-42 max-sm:row-start-1 max-sm:w-40 max-sm:justify-self-center">
          <svg
            viewBox="0 0 160 160"
            className="block h-full w-full overflow-visible"
            role="img"
            aria-label={`${v.label} by source`}
          >
            <circle cx="80" cy="80" r="62" fill="none" stroke="var(--cb-well)" strokeWidth={20} />
            {segs.map((s, i) => (
              <motion.circle
                key={s.label}
                cx="80"
                cy="80"
                r="62"
                fill="none"
                strokeWidth={20}
                stroke={`var(--cb-c${i + 1})`}
                className="cursor-pointer"
                onPointerEnter={() => setFocus(i)}
                onPointerLeave={() => setFocus(-1)}
                initial={{ pathLength: 0, rotate: -90 }}
                animate={{
                  pathLength: Math.max(0, s.len - GAP) / 100,
                  rotate: -90 + (s.start + GAP / 2) * 3.6,
                  opacity: focus < 0 || focus === i ? 1 : 0.32,
                  scale: focus === i ? 1.06 : 1,
                }}
                transition={{
                  pathLength: { duration: first ? 1.1 : 0.9, ease: IN_OUT, delay: first ? 0.7 + i * 0.18 : 0.1 },
                  rotate: { duration: first ? 1.1 : 0.9, ease: IN_OUT, delay: first ? 0.7 + i * 0.18 : 0.1 },
                  default: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
                }}
                style={{ originX: "50%", originY: "50%" }}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <b className="text-[26px] leading-[1.1] font-semibold tracking-[-0.03em]">
              <Count value={p ? (p.value / v.total) * 100 : 0} format={(n) => `${Math.round(n)}%`} duration={0.6} />
            </b>
            <small className="cb-faint text-xs">{p?.label}</small>
          </div>
        </div>
      </div>
    </>
  );
}
