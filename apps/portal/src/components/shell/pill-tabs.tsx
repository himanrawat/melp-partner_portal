"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { Link } from "../../i18n/navigation";
import { IN_OUT } from "./motion";

export interface PillLink<T extends string> {
  id: T;
  label: string;
  href: string;
}

/**
 * Adapted from Corbel by Code and Chill (MIT). Corbel's tabs: an ink pill whose two edges travel on their own toward the
 * new tab, and the label turns light exactly at its edge (a clipped copy of
 * the row). Here each tab is a page link. Measurements are physical
 * (offsetLeft), so the pill follows the tabs in right-to-left layouts too.
 */
export function PillTabs<T extends string>({ items, value, label }: Readonly<{ items: readonly PillLink<T>[]; value: T | null; label: string }>) {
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
      const W = box.scrollWidth;
      const H = box.offsetHeight;
      const L0 = el.offsetLeft;
      const R0 = W - (el.offsetLeft + el.offsetWidth);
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

  const cls = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2.5 text-[13.5px] font-semibold";
  return (
    <nav aria-label={label} className="m-noscroll min-w-0 max-w-full overflow-x-auto rounded-full bg-[var(--m-glass)] shadow-[inset_0_0_0_1px_var(--m-rim)]">
      <div ref={track} className="relative flex w-max gap-0.5 p-1">
        {items.map((it) => {
          const on = it.id === value;
          return (
            <Link
              key={it.id}
              href={it.href}
              data-tab={it.id}
              aria-current={on ? "page" : undefined}
              className={`${cls} relative z-[1] transition-colors ${on ? "" : "hover:bg-[var(--m-well)]"}`}
            >
              {it.label}
            </Link>
          );
        })}
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[2] flex gap-0.5 bg-[var(--m-ink)] p-1 text-[var(--m-on-ink)]"
          style={{ clipPath: clip, opacity: op }}
        >
          {items.map((it) => (
            <span key={it.id} className={cls}>
              {it.label}
            </span>
          ))}
        </motion.span>
      </div>
    </nav>
  );
}
