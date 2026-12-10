"use client";

import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

export type TipContent = { title: string; rows: { label: string; value: string; color?: string }[] };
type TipApi = { show: (x: number, y: number, tip: TipContent) => void; hide: () => void };

const noop: TipApi = { show: () => {}, hide: () => {} };
const TooltipContext = createContext<TipApi>(noop);

/** Show and hide the bento's single floating tooltip. */
export const useTooltip = () => useContext(TooltipContext);

/** One shared tooltip for every chart in the bento, placed in viewport coordinates. */
export function TooltipProvider({ mono, children }: Readonly<{ mono: string; children: ReactNode }>) {
  const [tip, setTip] = useState<(TipContent & { x: number; y: number }) | null>(null);
  const [pos, setPos] = useState({ l: 0, t: 0 });
  const box = useRef<HTMLDivElement>(null);
  const api = useMemo<TipApi>(() => ({ show: (x, y, t) => setTip({ ...t, x, y }), hide: () => setTip(null) }), []);

  useLayoutEffect(() => {
    if (!tip || !box.current) return;
    const r = box.current.getBoundingClientRect();
    let l = tip.x + 14;
    let t = tip.y - r.height - 12;
    if (l + r.width > window.innerWidth - 8) l = tip.x - r.width - 14;
    if (t < 8) t = tip.y + 16;
    setPos({ l, t });
  }, [tip]);

  return (
    <TooltipContext.Provider value={api}>
      {children}
      <div
        ref={box}
        role="tooltip"
        className={`pointer-events-none fixed z-50 whitespace-nowrap rounded-xl border border-border bg-popover/95 px-2.5 py-2 text-xs text-popover-foreground shadow-lg backdrop-blur-md transition-opacity duration-150 ${tip ? "opacity-100" : "opacity-0"}`}
        style={{ left: pos.l, top: pos.t }}
      >
        {tip && (
          <>
            <div className="mb-1 text-muted-foreground">{tip.title}</div>
            {tip.rows.map((r) => (
              <div key={r.label} className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  {r.color && <i className="inline-block size-2 rounded-[2px]" style={{ background: r.color }} />}
                  {r.label}
                </span>
                <b className="font-medium" style={{ fontFamily: mono, fontVariantNumeric: "tabular-nums" }}>
                  {r.value}
                </b>
              </div>
            ))}
          </>
        )}
      </div>
    </TooltipContext.Provider>
  );
}
