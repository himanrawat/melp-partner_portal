"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { Lock } from "lucide-react";
import { Link } from "../../../i18n/navigation";
import { IN_OUT } from "../lib/motion";

/** Tabs with a pill whose two edges travel on their own: it stretches toward
    the new tab, never scales, and the label turns light exactly at its edge. */
export interface PillItem<T extends string> {
  id: T;
  href?: string;
  label: string;
  count?: number;
  /** A page that lives only in the full template: a faint lock after the label. */
  locked?: boolean;
  /** Something drawn after the label, e.g. the More chevron. */
  trail?: ReactNode;
  /** Extra attributes for the button (aria-expanded on a menu trigger …). */
  attrs?: ButtonHTMLAttributes<HTMLButtonElement>;
  /** Replaces aria-current on this button (a menu trigger is not a page). */
  current?: boolean;
  /** Text for screen readers only, after the label. */
  sr?: string;
}

function renderTabLabel<T extends string>(it: Readonly<PillItem<T>>, copy: boolean, badgeSurface: string) {
  return (
    <>
      {it.label}
      {it.count ? (
        <span className={`min-w-5 rounded-full px-1.5 text-center text-[11px] leading-4 font-bold ${badgeSurface}`}>
          {it.count}
        </span>
      ) : null}
      {it.locked ? (
        <Lock size={12} strokeWidth={2.2} aria-hidden="true" className="-ml-0.5 flex-none opacity-55" />
      ) : null}
      {it.trail}
      {!copy && it.locked ? <span className="sr-only">, full template page</span> : null}
      {!copy && it.sr ? <span className="sr-only">{it.sr}</span> : null}
    </>
  );
}

function tabHoverClass(active: boolean, ink: boolean): string {
  if (active) return "";
  return ink ? "hover:bg-[var(--cb-well)]" : "cb-muted hover:text-[var(--cb-text)]";
}

export function PillTabs<T extends string>({
  items,
  value,
  onSelect,
  label,
  variant,
}: Readonly<{
  items: readonly PillItem<T>[];
  value: T | null;
  onSelect?: (v: T) => void;
  label: string;
  variant: "ink" | "glass";
}>) {
  const track = useRef<HTMLDivElement>(null);
  const l = useMotionValue(0);
  const r = useMotionValue(0);
  const t = useMotionValue(0);
  const b = useMotionValue(0);
  const op = useMotionValue(0);
  const clip = useTransform([l, r, t, b], ([a, c, d, e]) => `inset(${d}px ${c}px ${e}px ${a}px round 999px)`);
  const prev = useRef<[number, number] | null>(null);
  const reduce = useReducedMotion();
  const place = useCallback(
    (animated: boolean) => {
      const box = track.current;
      if (!box) return;
      const el = value ? box.querySelector<HTMLElement>(`[data-tab="${value}"]`) : null;
      if (!el?.offsetWidth) {
        animate(op, 0, { duration: 0.2 });
        prev.current = null;
        return;
      }
      const W = box.scrollWidth,
        H = box.offsetHeight;
      const L0 = el.offsetLeft,
        R0 = W - (el.offsetLeft + el.offsetWidth);
      t.set(el.offsetTop);
      b.set(H - (el.offsetTop + el.offsetHeight));
      const p = prev.current;
      prev.current = [L0, R0];
      if (!animated || reduce || !p) {
        l.set(L0);
        r.set(R0);
        animate(op, 1, { duration: p || !animated ? 0 : 0.25 });
        return;
      }
      animate(op, 1, { duration: 0.2 });
      const right = L0 > p[0];
      animate(l, L0, { duration: right ? 0.55 : 0.36, ease: right ? IN_OUT : [0.22, 1, 0.36, 1] });
      animate(r, R0, { duration: right ? 0.36 : 0.55, ease: right ? [0.22, 1, 0.36, 1] : IN_OUT });
    },
    [value, reduce, l, r, t, b, op],
  );
  useLayoutEffect(() => {
    place(true);
  }, [place]);
  useEffect(() => {
    const box = track.current;
    if (!box) return;
    const ro = new ResizeObserver(() => place(false));
    ro.observe(box);
    return () => ro.disconnect();
  }, [place]);
  const ink = variant === "ink";
  const labelRow = (copy: boolean) => {
    const badgeSurface = copy && ink ? "bg-white/20 [.cb[data-theme=dark]_&]:bg-black/15" : "cb-well";
    return items.map((it) => {
      const on = it.id === value;
      const inner = renderTabLabel(it, copy, badgeSurface);
      const size = ink ? "px-4 py-2.5 text-[13.5px]" : "px-[15px] py-2 text-[13.5px]";
      const cls = `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold ${size}`;
      const className = `${cls} relative z-1 transition-colors ${tabHoverClass(on, ink)}`;
      if (copy) {
        return (
          <span key={it.id} className={cls}>
            {inner}
          </span>
        );
      }
      if (it.href) {
        return (
          <Link
            key={it.id}
            href={it.href}
            data-tab={it.id}
            aria-current={(it.current ?? on) ? "page" : undefined}
            className={className}
          >
            {inner}
          </Link>
        );
      }
      return (
        <button
          key={it.id}
          type="button"
          data-tab={it.id}
          aria-current={(it.current ?? on) ? "page" : undefined}
          {...it.attrs}
          onClick={() => onSelect?.(it.id)}
          className={className}
        >
          {inner}
        </button>
      );
    });
  };
  return (
    <nav
      aria-label={label}
      className={`cb-noscroll max-w-full min-w-0 overflow-x-auto rounded-full ${ink ? "bg-(--cb-glass) shadow-[inset_0_0_0_1px_var(--cb-rim)]" : "bg-(--cb-glass) shadow-[inset_0_0_0_1px_var(--cb-rim),var(--cb-shadow)] backdrop-blur-md"}`}
    >
      <div ref={track} className="relative flex w-max gap-0.5 p-1">
        {labelRow(false)}
        <motion.span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-2 flex gap-0.5 p-1 ${ink ? "bg-(--cb-pill) text-(--cb-on-pill)" : "bg-(--cb-glass-3) [.cb[data-theme=dark]_&]:bg-white/15"}`}
          style={{ clipPath: clip, opacity: op }}
        >
          {labelRow(true)}
        </motion.span>
      </div>
    </nav>
  );
}
