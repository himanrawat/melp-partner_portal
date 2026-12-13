"use client";

import { useEffect, useMemo, useState } from "react";
import type { Fmt } from "./types";

export const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/** Smooth path with horizontal tangents at every point. */
export function smoothPath(pts: ReadonlyArray<readonly [number, number]>): string {
  return pts
    .map(([x, y], i) => {
      if (i === 0) return `M ${x.toFixed(1)} ${y.toFixed(1)}`;
      const [px, py] = pts[i - 1]!;
      const m = (px + x) / 2;
      return `C ${m.toFixed(1)} ${py.toFixed(1)}, ${m.toFixed(1)} ${y.toFixed(1)}, ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

/** Counts from 0 to `target`; returns `target` straight away when disabled. */
export function useCountUp(target: number, enabled: boolean, duration = 1300): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      setV(target * (1 - Math.pow(1 - p, 4)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, enabled, duration]);
  return enabled ? v : target;
}

/** Cached currency and number formatters for one locale. */
export function useFormatter(locale: string): Fmt {
  return useMemo<Fmt>(() => {
    const cache: Record<string, Intl.NumberFormat> = {};
    const get = (k: string, o: Intl.NumberFormatOptions) => (cache[k] ??= new Intl.NumberFormat(locale, o));
    return {
      usd: (v, d = 0) =>
        get(`u${d}`, { style: "currency", currency: "USD", minimumFractionDigits: d, maximumFractionDigits: d }).format(
          v,
        ),
      num: (v, d = 0) => get(`n${d}`, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v),
    };
  }, [locale]);
}
