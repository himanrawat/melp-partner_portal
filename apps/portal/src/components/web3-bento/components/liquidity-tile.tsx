"use client";

import { useEffect, useState } from "react";
import { EASE } from "../lib";
import type { Fmt, Web3Liquidity } from "../types";
import { Tile } from "./tile";

/** Liquidity-pool price range with a live price marker. */
export function LiquidityTile({
  lp,
  fmt,
  accent,
  accent2,
  reduced,
}: Readonly<{ lp: Web3Liquidity; fmt: Fmt; accent: string; accent2: string; reduced: boolean }>) {
  const [price, setPrice] = useState(lp.price);
  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => setPrice((p) => p * (1 + (Math.random() - 0.5) * 0.006)), 1800);
    return () => window.clearInterval(id);
  }, [reduced]);
  const lo = lp.min - (lp.max - lp.min) * 0.45;
  const hi = lp.max + (lp.max - lp.min) * 0.45;
  const pos = (v: number) => ((v - lo) / (hi - lo)) * 100;
  const inRange = price >= lp.min && price <= lp.max;
  const tone = inRange ? accent : accent2;

  return (
    <Tile
      title={`${lp.pair} · ${lp.fee}`}
      className="lg:col-start-3 lg:row-start-3"
      action={
        <span
          className="rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold"
          style={{ background: `color-mix(in oklch, ${tone} 18%, transparent)`, color: tone }}
        >
          {inRange ? "In range" : "Out of range"}
        </span>
      }
    >
      <p className="font-mono text-[22px] font-semibold tabular-nums">{fmt.usd(price, 2)}</p>
      <p className="font-mono text-[11px] text-muted-foreground">current price</p>

      <div
        className="relative mt-6 h-10"
        role="img"
        aria-label={`Range ${fmt.usd(lp.min)} to ${fmt.usd(lp.max)}, price ${fmt.usd(price, 2)}`}
      >
        <div className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-muted" />
        <div
          className="absolute top-1/2 h-10 -translate-y-1/2 rounded-[10px]"
          style={{
            left: `${pos(lp.min)}%`,
            width: `${pos(lp.max) - pos(lp.min)}%`,
            background: `repeating-linear-gradient(135deg, color-mix(in oklch, ${accent} 26%, transparent) 0 6px, color-mix(in oklch, ${accent} 12%, transparent) 6px 12px)`,
            boxShadow: `inset 0 0 0 1px color-mix(in oklch, ${accent} 55%, transparent)`,
          }}
        />
        <div
          className="absolute top-1/2 h-14 w-0.75 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground"
          style={{ left: `${Math.max(2, Math.min(98, pos(price)))}%`, transition: `left 900ms ${EASE}` }}
        />
      </div>
      <div className="mt-2 flex justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
        <span style={{ marginLeft: `${pos(lp.min) - 6}%` }}>{fmt.num(lp.min)}</span>
        <span style={{ marginRight: `${100 - pos(lp.max) - 6}%` }}>{fmt.num(lp.max)}</span>
      </div>
      <p className="mt-auto pt-4 text-[12px] text-muted-foreground">
        Fees earned <span className="font-mono font-semibold text-foreground tabular-nums">{fmt.usd(lp.fees, 2)}</span>
      </p>
    </Tile>
  );
}
