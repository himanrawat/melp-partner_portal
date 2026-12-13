"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { InfoDot } from "../components/info-dot";
import { DAYPARTS, DAYPART_SHORT, DAYS, Scope, heat } from "../data/dashboard";
import { num } from "../lib/format";
import { useHasChanged } from "../lib/hooks";
import { BACK } from "../lib/motion";

export function Heatmap({ scope }: Readonly<{ scope: Scope }>) {
  const h = heat(scope);
  const max = Math.max(...h.flat());
  const level = (v: number) => (v <= 0 ? 0 : Math.max(1, Math.ceil((v / max) * 4)));
  const [hot, setHot] = useState<{ r: number; c: number; x: number; y: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const first = !useHasChanged(scope);
  const busiest = h.flatMap((row, r) => row.map((v, c) => ({ v, r, c }))).sort((a, b) => b.v - a.v)[0];
  const show = (r: number, c: number, el: HTMLElement) => {
    const card = cardRef.current?.getBoundingClientRect();
    const rc = el.getBoundingClientRect();
    if (!card) return;
    setHot({ r, c, x: rc.left - card.left + rc.width / 2, y: rc.top - card.top });
  };
  return (
    <div ref={cardRef} className="relative">
      <header className="mb-3.5 flex min-h-8 items-center gap-2.5">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          Visits by time <InfoDot text="When people visit the website and walk into the shops, last 4 weeks." />
        </h2>
        <div className="cb-faint ml-auto flex items-center gap-1 text-[11px]" aria-hidden="true">
          <span className="mx-0.75">0</span>
          {[0, 1, 2, 3, 4].map((l) => (
            <i
              key={l}
              className={`h-3.5 w-3.5 rounded ${l >= 3 ? "max-sm:hidden" : ""}`}
              style={{ background: `var(--cb-heat-${l})` }}
            />
          ))}
          <span className="mx-0.75">{max >= 1000 ? `${Math.round(max / 1000)}k+` : max}</span>
        </div>
      </header>
      <div
        className="grid grid-cols-[98px_repeat(7,minmax(0,1fr))] items-center gap-1.75 max-md:grid-cols-[50px_repeat(7,minmax(0,1fr))] max-md:gap-1.25"
        role="img"
        aria-label={
          busiest
            ? `Busiest: ${DAYS[busiest.c]} ${DAYPARTS[busiest.r]} with ${num(busiest.v)} visits.`
            : "Visits by time"
        }
        onPointerLeave={() => setHot(null)}
      >
        <span />
        {DAYS.map((d) => (
          <span key={d} className="cb-faint text-center text-[11px]">
            {d}
          </span>
        ))}
        {h.map((row, r) => (
          <div key={DAYPARTS[r]} className="contents">
            <span className="cb-faint text-[11px] whitespace-nowrap">
              <span className="max-md:hidden">{DAYPARTS[r]}</span>
              <span className="md:hidden">{DAYPART_SHORT[r]}</span>
            </span>
            {row.map((v, c) => {
              const dist = Math.hypot(r - 1.5, c - 3);
              return (
                <span key={DAYS[c]} className="h-8 max-md:h-6.5" onPointerEnter={(e) => show(r, c, e.currentTarget)}>
                  <motion.i
                    key={`${scope}`}
                    className="block h-full rounded-[10px] max-md:rounded-[7px]"
                    style={{
                      background: `var(--cb-heat-${level(v)})`,
                      boxShadow:
                        hot?.r === r && hot.c === c
                          ? "0 0 0 2px var(--cb-surface), 0 0 0 3.5px var(--cb-primary)"
                          : undefined,
                      transition: "background-color .35s, box-shadow .2s",
                    }}
                    initial={first ? { scale: 0.3, opacity: 0 } : { scale: 0.55, opacity: 0.4 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={
                      first
                        ? { duration: 0.7, ease: BACK, delay: 0.6 + (r * 7 + c) * 0.027 }
                        : { duration: 0.6, ease: BACK, delay: 0.1 + dist * 0.06 }
                    }
                  />
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <AnimatePresence>
        {hot && (
          <motion.div
            className="cb-tip pointer-events-none absolute top-0 left-0 z-3 grid gap-px rounded-[10px] px-2.75 py-1.75 text-xs whitespace-nowrap"
            initial={{ opacity: 0, scale: 0.94, x: hot.x, y: hot.y - 52 }}
            animate={{ opacity: 1, scale: 1, x: hot.x, y: hot.y - 52 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{
              x: { duration: 0.35, ease: [0.22, 1, 0.36, 1] },
              y: { duration: 0.35, ease: [0.22, 1, 0.36, 1] },
              default: { duration: 0.25, ease: BACK },
            }}
            style={{ translateX: "-50%" }}
            aria-hidden="true"
          >
            <b className="font-semibold">{num(h[hot.r]?.[hot.c] ?? 0)} visits</b>
            <span className="opacity-70">
              {DAYS[hot.c]}, {DAYPARTS[hot.r]}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
