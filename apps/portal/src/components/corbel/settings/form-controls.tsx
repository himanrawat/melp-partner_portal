"use client";

import { type ReactNode } from "react";
import { motion } from "motion/react";
import { CALM } from "../lib/motion";

export function Switch({
  on,
  onChange,
  label,
}: Readonly<{ on: boolean; onChange: (v: boolean) => void; label: string }>) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-7 w-12 flex-none items-center rounded-full p-0.75 transition-colors duration-300 ${on ? "bg-(--cb-pill)" : "bg-(--cb-line-2)"}`}
    >
      <motion.span
        aria-hidden="true"
        className={`block h-5.5 w-5.5 rounded-full shadow-[0_1px_3px_rgba(0,0,0,.2)] ${on ? "bg-(--cb-on-pill)" : "bg-white"}`}
        initial={false}
        animate={{ x: on ? 20 : 0 }}
        transition={{ duration: 0.4, ease: CALM }}
      />
    </button>
  );
}

export function Field({
  label,
  children,
  hint,
  err,
  wide = false,
}: Readonly<{ label: string; children: ReactNode; hint?: string; err?: string | null; wide?: boolean }>) {
  return (
    <label className={`grid min-w-0 gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <span className="cb-muted text-[12.5px] font-semibold">{label}</span>
      {children}
      {err && <span className="text-[12px] font-semibold text-(--cb-down)">{err}</span>}
      {!err && hint && <span className="cb-faint text-[12px]">{hint}</span>}
    </label>
  );
}

export function SetCard({
  i,
  title,
  sub,
  children,
  action,
}: Readonly<{ i: number; title: string; sub: string; children?: ReactNode; action?: ReactNode }>) {
  return (
    <motion.section
      aria-label={title}
      className="cb-pane grid gap-4.5 p-4 sm:px-5.5 sm:py-5"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, ease: CALM, delay: 0.05 + i * 0.07 }}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{title}</h2>
          <p className="cb-faint mt-0.5 text-[13px]">{sub}</p>
        </div>
        {action}
      </header>
      {children}
    </motion.section>
  );
}

export function Row({
  title,
  desc,
  children,
  id,
}: Readonly<{ title: string; desc: string; children: ReactNode; id?: string }>) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <span className="grid min-w-0 flex-1 basis-55 gap-px">
        <b id={id} className="font-semibold">
          {title}
        </b>
        <small className="cb-faint text-[12.5px]">{desc}</small>
      </span>
      {children}
    </div>
  );
}

export const INPUT = "cb-input";
