"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useElementSize } from "../../shared/hooks";
import { fmt } from "../lib/format";
import { squarify } from "../lib/squarify";
import type { CategoriesData } from "../types";
import { CountUp } from "./primitives";
import { useTooltip } from "./tooltip";

const GAP = 6;

const TileIcon = () => (
  <svg viewBox="0 0 14 14" className="size-3.5 shrink-0" aria-hidden="true">
    <rect x="1" y="1" width="12" height="12" rx="4" fill="currentColor" opacity=".9" />
    <path d="M7 3.6l1 2.4 2.4 1-2.4 1L7 10.4 6 8 3.6 7 6 6z" fill="var(--tile-bg)" />
  </svg>
);

/** Category treemap; tiles grow from the centre and re-flow when the period changes. */
const INK_CLASS = { light: "text-white", dark: "text-neutral-950", auto: "text-foreground" };

export function Treemap({ data, period, mono }: Readonly<{ data: CategoriesData; period: number; mono: string }>) {
  const [ref, { width: W, height: H }] = useElementSize<HTMLDivElement>();
  const tip = useTooltip();
  const [placed, setPlaced] = useState(false);
  useEffect(() => {
    if (!W) return;
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setPlaced(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [W]);

  const items = data.items
    .map((i) => ({ name: i.name, group: i.group, v: i.values[period] ?? 0 }))
    .sort((a, b) => b.v - a.v);
  const total = items.reduce((a, b) => a + b.v, 0) || 1;
  const rects = W ? squarify(items, 0, 0, W + GAP, H + GAP) : [];
  const periodLabel = data.periods[period]?.label;

  return (
    <div ref={ref} className="relative mt-1.5 h-75 sm:h-85" role="img" aria-label={`${data.title}, ${periodLabel}`}>
      {rects.map((r) => {
        const g = data.groups.find((x) => x.id === r.group);
        if (!g) return null;
        const w = r.w - GAP,
          h = r.h - GAP;
        const share = Number(((r.v / total) * 100).toFixed(2)) + "%";
        const chars = fmt(r.v).length;
        let fs = Math.min(30, (w - 24 - 58) / (chars * 0.62));
        let showPct = true;
        if (fs < 17) {
          showPct = false;
          fs = Math.min(30, (w - 24) / (chars * 0.62));
        }
        const tiny = fs < 12 || h < 54 || w < 60;
        const showName = h >= 78 && w >= 96;
        const ink = INK_CLASS[g.ink ?? "auto"];
        const style = {
          left: placed ? r.x : W / 2,
          top: placed ? r.y : H / 2,
          width: placed ? w : 0,
          height: placed ? h : 0,
          background: g.color,
          "--tile-bg": g.color,
        } as CSSProperties;
        return (
          <div
            key={r.name}
            className={`absolute flex flex-col justify-between overflow-hidden rounded-[14px] p-3 transition-[left,top,width,height,filter] duration-700 ease-[cubic-bezier(.2,.9,.25,1)] hover:brightness-[1.08] motion-reduce:transition-none ${ink}`}
            style={style}
            onPointerMove={(e) =>
              tip.show(e.clientX, e.clientY, {
                title: `${periodLabel} · ${g.name}`,
                rows: [
                  { label: r.name, value: fmt(r.v), color: g.color },
                  { label: "Share", value: share },
                ],
              })
            }
            onPointerLeave={() => tip.hide()}
          >
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold tracking-[0.04em] uppercase">
              <TileIcon />
              {showName && <span className="truncate">{r.name}</span>}
            </div>
            {!tiny && (
              <div className="flex items-end justify-between gap-1.5">
                <span
                  className="leading-[.9] font-medium tracking-[-0.04em]"
                  style={{ fontFamily: mono, fontSize: fs, fontVariantNumeric: "tabular-nums" }}
                >
                  <CountUp value={r.v} duration={900} />
                </span>
                {showPct && (
                  <span
                    className="rounded-md bg-black/80 px-1.25 py-0.75 text-[10px] font-medium tracking-[-0.02em] text-white"
                    style={{ fontFamily: mono }}
                  >
                    {share}
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
