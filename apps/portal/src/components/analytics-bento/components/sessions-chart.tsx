"use client";

import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { useElementSize, usePrefersReducedMotion } from "../../shared/hooks";
import { easeOutCubic, fmt, smoothPath } from "../lib/format";
import type { ColorPair, SessionLabels } from "../types";
import { useTooltip } from "./tooltip";

const PAD = 18;

/** Desktop waves above the centre line, mobile below; prior periods fade behind. */
export function SessionsChart({
  desktop,
  mobile,
  labels,
  colors,
}: Readonly<{
  desktop: readonly number[][];
  mobile: readonly number[][];
  labels: SessionLabels;
  colors: { desktop: ColorPair; mobile: ColorPair };
}>) {
  const [ref, { width: W, height: H }] = useElementSize<HTMLDivElement>();
  const reduce = usePrefersReducedMotion();
  const tip = useTooltip();
  const id = useId().replaceAll(":", "");
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const [hover, setHover] = useState<number | null>(null);
  const n = desktop[0]?.length ?? 0;
  const max = Math.max(1, ...desktop.flat(), ...mobile.flat());
  const mid = H / 2;
  const X = (i: number) => PAD + 6 + (i / (n - 1)) * (W - 2 * PAD - 12);
  const sets = useMemo(
    () => [...desktop.map((a, k) => ({ a, dir: -1, k, g: "d" })), ...mobile.map((a, k) => ({ a, dir: 1, k, g: "m" }))],
    [desktop, mobile],
  );

  useEffect(() => {
    if (!W || !H) return;
    const centre = H / 2,
      amp = H / 2 - 14;
    const x = (i: number) => PAD + 6 + (i / (n - 1)) * (W - 2 * PAD - 12);
    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      const t = (now - t0) / 1000;
      const grow = reduce ? 1 : easeOutCubic(Math.min(1, t / 1.3));
      sets.forEach((s, j) => {
        const breathe = reduce ? 1 : 1 + Math.sin(t * 1.2 + s.k * 0.9) * 0.035;
        const P = s.a.map(
          (v, i) => [x(i), centre + s.dir * (3 + (v / max) * amp * grow * breathe)] as [number, number],
        );
        paths.current[j]?.setAttribute("d", smoothPath(P));
      });
      if (!reduce) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [W, H, n, sets, reduce, max]);

  const move = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - PAD - 6) / (W - 2 * PAD - 12)) * (n - 1))));
    setHover(i);
    tip.show(r.left + X(i), r.top + 12, {
      title: `${String(i % 24).padStart(2, "0")}:00 · ${labels.current}`,
      rows: [
        { label: labels.desktop, value: fmt(desktop[0]?.[i] ?? 0), color: colors.desktop[0] },
        { label: labels.mobile, value: fmt(mobile[0]?.[i] ?? 0), color: colors.mobile[1] },
      ],
    });
  };

  return (
    <div
      ref={ref}
      className="relative min-h-35 flex-1 overflow-hidden rounded-[18px] border border-border bg-muted/40 dark:bg-muted/30"
    >
      {W > 0 && (
        <svg
          width={W}
          height={H}
          className="block"
          role="img"
          aria-label={`${labels.desktop} and ${labels.mobile} by hour`}
        >
          <defs>
            <linearGradient id={`${id}d`} x1="0" x2="1" y1="0" y2="0">
              <stop offset=".1" style={{ stopColor: colors.desktop[0] }} />
              <stop offset=".9" style={{ stopColor: colors.desktop[1] }} />
            </linearGradient>
            <linearGradient id={`${id}m`} x1="0" x2="1" y1="0" y2="0">
              <stop offset=".15" style={{ stopColor: colors.mobile[0] }} />
              <stop offset=".85" style={{ stopColor: colors.mobile[1] }} />
            </linearGradient>
          </defs>
          {Array.from({ length: 9 }, (_, i) => 10 + ((H - 20) * i) / 8).map((y) => (
            <g key={y} className="stroke-muted-foreground/50">
              <line x1={8} x2={14} y1={y} y2={y} strokeWidth={1} />
              <line x1={W - 14} x2={W - 8} y1={y} y2={y} strokeWidth={1} />
            </g>
          ))}
          <line x1={PAD + 6} x2={W - PAD - 6} y1={mid} y2={mid} className="stroke-border" strokeWidth={1} />
          {sets.map((s, j) => (
            <path
              key={`${s.g}${s.k}`}
              ref={(el) => {
                paths.current[j] = el;
              }}
              fill="none"
              stroke={`url(#${id}${s.g})`}
              strokeWidth={s.k === 0 ? 2.5 : 1.6}
              strokeLinecap="round"
              opacity={[1, 0.55, 0.3][s.k] ?? 0.3}
            />
          ))}
          {hover !== null && (
            <line
              x1={X(hover)}
              x2={X(hover)}
              y1={4}
              y2={H - 4}
              className="stroke-muted-foreground/60"
              strokeWidth={1}
            />
          )}
          <rect
            width={W}
            height={H}
            fill="transparent"
            onPointerMove={move}
            onPointerLeave={() => {
              setHover(null);
              tip.hide();
            }}
          />
        </svg>
      )}
    </div>
  );
}
