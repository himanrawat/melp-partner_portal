"use client";

import { useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";
import { PALETTE_OPTS } from "../data/settings";
import { CALM } from "../lib/motion";
import { CorbelPalette } from "../types";

/**
 * The palette choice as a radio group. `labels` gives each palette its name
 * (translated in the portal; the template's English names otherwise), and
 * `labelledBy` the id of the text that names the group.
 */
export function PalettePicker({
  value,
  onChange,
  labels,
  labelledBy = "cb-set-pal",
}: Readonly<{
  value: CorbelPalette;
  onChange: (p: CorbelPalette) => void;
  labels?: Readonly<Record<CorbelPalette, string>>;
  labelledBy?: string;
}>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (i: number) => (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const advances = e.key === "ArrowRight" || e.key === "ArrowDown";
    const retreats = e.key === "ArrowLeft" || e.key === "ArrowUp";
    const d = Number(advances) - Number(retreats);
    if (!d) return;
    e.preventDefault();
    const n = (i + d + PALETTE_OPTS.length) % PALETTE_OPTS.length;
    const opt = PALETTE_OPTS[n];
    if (!opt) return;
    onChange(opt.id);
    refs.current[n]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:grid-cols-4"
    >
      {PALETTE_OPTS.map((p, i) => {
        const on = p.id === value;
        return (
          <button
            key={p.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(p.id)}
            onKeyDown={onKey(i)}
            className={`relative flex items-center gap-2.5 rounded-[14px] p-2 pr-3.5 text-[13px] font-semibold transition-[background-color,box-shadow] duration-300 ${on ? "bg-(--cb-glass-3) shadow-[inset_0_0_0_1.5px_var(--cb-text)]" : "bg-(--cb-glass-2) shadow-[inset_0_0_0_1px_var(--cb-line-2)] hover:bg-(--cb-glass-3)"}`}
          >
            <span
              aria-hidden="true"
              className="grid h-8 w-8 flex-none grid-cols-2 overflow-hidden rounded-[10px] shadow-[inset_0_0_0_1px_rgba(0,0,0,.08)]"
            >
              {p.sw.map((c) => (
                <i key={c} style={{ background: c }} />
              ))}
            </span>
            {labels?.[p.id] ?? p.label}
            <AnimatePresence initial={false}>
              {on && (
                <motion.span
                  aria-hidden="true"
                  className="ml-auto grid h-4.5 w-4.5 place-items-center rounded-full bg-(--cb-pill) text-(--cb-on-pill)"
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.7 }}
                  transition={{ duration: 0.35, ease: CALM }}
                >
                  <Check size={11} strokeWidth={3} />
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        );
      })}
    </div>
  );
}
