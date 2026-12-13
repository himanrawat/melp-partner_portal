"use client";

import { useEffect, useRef, useState } from "react";
import { useMounted } from "../../shared/hooks";
import type { Web3Card } from "../types";
import { CardFace } from "./card-face";
import { Tile } from "./tile";

const PEEK = 46;

/** Fanned card stack that tucks under a frosted panel; click a card to bring it forward. */
export function CardsTile({ cards, reduced }: Readonly<{ cards: readonly Web3Card[]; reduced: boolean }>) {
  const [order, setOrder] = useState(() => cards.map((c) => c.id));
  const mounted = useMounted();
  const depth = order.length - 1;
  const front = cards.find((c) => c.id === order.at(-1));
  const [glare, setGlare] = useState(30);
  const dragGlare = useRef(false);

  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      setGlare((g) => (dragGlare.current ? g : 30 + Math.sin((now - t0) / 2600) * 30));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  if (!front) return null;

  return (
    <Tile
      title={
        <span>
          Cards <sup className="font-mono text-[10px]">{cards.length}</sup>
        </span>
      }
      className="lg:col-start-3 lg:row-start-1"
    >
      <div
        className="relative -mx-5 -mb-5 flex flex-1 flex-col justify-end overflow-hidden pt-1"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          dragGlare.current = true;
          setGlare(((e.clientX - r.left) / r.width) * 100);
        }}
        onPointerLeave={() => {
          dragGlare.current = false;
        }}
      >
        <div className="relative">
          {order.map((id, pos) => {
            const c = cards.find((x) => x.id === id);
            if (!c) return null;
            const fromFront = order.length - 1 - pos;
            const isFront = fromFront === 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => !isFront && setOrder((o) => [...o.filter((x) => x !== id), id])}
                aria-label={`${c.label} card ending ${c.last4}${isFront ? ", selected" : ", bring to front"}`}
                aria-pressed={isFront}
                className="group absolute left-1/2 block w-[calc(100%-32px)] max-w-75 rounded-xl p-0 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                style={{
                  top: (depth - fromFront) * PEEK,
                  zIndex: pos + 1,
                  transform: `translateX(-50%) scale(${1 - fromFront * 0.055}) translateY(${mounted ? 0 : 20}px)`,
                  transformOrigin: "top center",
                  opacity: mounted ? 1 : 0,
                  color: c.ink,
                  boxShadow: "0 -10px 28px -14px oklch(0 0 0 / 0.75)",
                  transition: reduced
                    ? "none"
                    : `top 650ms cubic-bezier(0.34, 1.35, 0.64, 1), transform 650ms cubic-bezier(0.34, 1.35, 0.64, 1), opacity 500ms ease ${pos * 90}ms`,
                  cursor: isFront ? "default" : "pointer",
                }}
              >
                {/* fixed bank-card ratio (85.6 × 54 mm) without relying on aspect-ratio on a button */}
                <span className="relative block w-full" style={{ paddingTop: "63.08%" }}>
                  <span className="absolute inset-0 block">
                    <CardFace c={c} glare={glare + fromFront * 18} />
                  </span>
                </span>
              </button>
            );
          })}

          {/* Spacer: gives the stack its real height so the front card is never squeezed */}
          <div
            aria-hidden
            className="invisible mx-auto w-[calc(100%-32px)] max-w-75 shrink-0"
            style={{ marginTop: depth * PEEK }}
          >
            <div style={{ paddingTop: "30%" }} />
          </div>
        </div>

        {/* Frosted panel the stack tucks under */}
        <div
          className="relative z-10 flex shrink-0 items-end justify-between gap-3 px-5 pb-4"
          style={{
            height: 88,
            background: "color-mix(in oklch, var(--card) 72%, transparent)",
            backdropFilter: "blur(18px) saturate(1.3)",
            WebkitBackdropFilter: "blur(18px) saturate(1.3)",
            borderTop: "1px solid color-mix(in oklch, var(--foreground) 10%, transparent)",
          }}
          aria-live="polite"
        >
          <div className="min-w-0">
            <p className="truncate font-mono text-[15px] font-semibold tracking-[0.08em] tabular-nums">
              •••• •••• •••• {front.last4}
            </p>
            <p className="mt-1 truncate text-[11px] text-muted-foreground">
              {front.holder ?? front.label}
              {front.expiry ? ` · ${front.expiry}` : ""}
            </p>
          </div>
          {front.balance && (
            <p className="shrink-0 font-mono text-[15px] font-semibold tabular-nums">{front.balance}</p>
          )}
        </div>
      </div>
    </Tile>
  );
}
