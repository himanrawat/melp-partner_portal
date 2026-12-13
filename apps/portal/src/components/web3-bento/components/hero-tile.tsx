"use client";

import { useState } from "react";
import { useMounted } from "../../shared/hooks";
import { EASE, useCountUp } from "../lib";
import type { Fmt } from "../types";
import { Tile } from "./tile";

/** Greeting, net worth and a 30-day strip of daily profit and loss. */
export function HeroTile({
  account,
  history,
  fmt,
  accent,
  accent2,
  reduced,
}: Readonly<{
  account: string;
  history: readonly number[];
  fmt: Fmt;
  accent: string;
  accent2: string;
  reduced: boolean;
}>) {
  const mounted = useMounted();
  const value = history.at(-1) ?? 0;
  const shown = useCountUp(value, !reduced);
  const month = history.slice(-31);
  const start = month[0] ?? value;
  const daily = month.slice(1).map((v, i) => (v / month[i]! - 1) * 100);
  const maxAbs = Math.max(...daily.map(Math.abs), 0.01);
  const change = value - start;
  const pct = (value / start - 1) * 100;
  const [hover, setHover] = useState<number | null>(null);
  const [today] = useState(() => new Date());
  const dayLabel = (i: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (daily.length - 1 - i));
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };
  const hovered = hover !== null ? daily[hover] : undefined;

  let hoverLabel = "Daily PnL";
  if (hover !== null && hovered !== undefined) {
    const sign = hovered >= 0 ? "+" : "−";
    hoverLabel = `${dayLabel(hover)} · ${sign}${Math.abs(hovered).toFixed(2)}%`;
  }

  return (
    <Tile className="sm:col-span-2 lg:col-span-2 lg:col-start-1 lg:row-start-1">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0">
          <p className="text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] sm:text-[34px]">
            gm, <span style={{ color: accent }}>{account}</span>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">Here’s your onchain month at a glance.</p>
        </div>
        <div className="text-right">
          <p className="text-[12px] text-muted-foreground">Net worth</p>
          <p className="font-mono text-[34px] leading-none font-semibold tracking-[-0.04em] tabular-nums sm:text-[40px]">
            {fmt.usd(shown)}
          </p>
          <p className="mt-1.5 font-mono text-[12px] tabular-nums">
            <span style={{ color: change >= 0 ? accent : accent2 }}>
              {change >= 0 ? "+" : "−"}
              {fmt.usd(Math.abs(change))} ({pct.toFixed(1)}%)
            </span>
            <span className="text-muted-foreground"> · 30d</span>
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-1 flex-col">
        <div className="flex flex-1 items-end gap-0.75" style={{ minHeight: 64 }} onPointerLeave={() => setHover(null)}>
          {daily.map((d, i) => {
            const h = 18 + (Math.abs(d) / maxAbs) * 82;
            const up = d >= 0;
            const selectedOpacity = hover === i ? 1 : 0.25;
            const opacity = hover === null ? 0.35 + (Math.abs(d) / maxAbs) * 0.65 : selectedOpacity;
            return (
              <button
                key={dayLabel(i)}
                type="button"
                onPointerEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${dayLabel(i)}: ${up ? "+" : "−"}${Math.abs(d).toFixed(2)}%`}
                className="relative flex-1 rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                style={{
                  height: mounted ? `${h}%` : "6%",
                  background: up ? accent : accent2,
                  opacity,
                  transition: `height 900ms ${EASE} ${i * 18}ms, opacity 200ms ease`,
                }}
              />
            );
          })}
        </div>
        <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-muted-foreground">
          <span>{dayLabel(0)}</span>
          <span className="text-foreground" aria-live="polite">
            {hoverLabel}
          </span>
          <span>Today</span>
        </div>
      </div>
    </Tile>
  );
}
