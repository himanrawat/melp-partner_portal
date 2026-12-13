"use client";

import { useState } from "react";
import { useMounted } from "../../shared/hooks";
import { EASE } from "../lib";
import type { Fmt, Web3Allocation } from "../types";
import { Tile } from "./tile";

/** Segmented bar of holdings with a two-column legend. */
export function AllocationTile({
  allocation,
  fmt,
  accent,
  accent2,
}: Readonly<{ allocation: readonly Web3Allocation[]; fmt: Fmt; accent: string; accent2: string }>) {
  const mounted = useMounted();
  const total = allocation.reduce((s, a) => s + a.value, 0) || 1;
  const colors = [accent, accent2, "oklch(0.78 0.04 280)", "oklch(0.6 0.03 280)", "oklch(0.42 0.02 280)"];
  const colorAt = (i: number) => colors[i % colors.length];
  const [hover, setHover] = useState<number | null>(null);

  return (
    <Tile title="Allocation" className="lg:col-start-3 lg:row-start-2">
      <p className="font-mono text-[22px] font-semibold tabular-nums">{fmt.usd(total)}</p>
      <div className="mt-4 flex h-9 gap-1" onPointerLeave={() => setHover(null)}>
        {allocation.map((a, i) => (
          <span
            key={a.symbol}
            onPointerEnter={() => setHover(i)}
            className="rounded-lg"
            style={{
              flexBasis: mounted ? `${(a.value / total) * 100}%` : `${100 / allocation.length}%`,
              background: colorAt(i),
              opacity: hover === null || hover === i ? 1 : 0.3,
              transition: `flex-basis 1000ms ${EASE} ${200 + i * 60}ms, opacity 200ms ease`,
            }}
            aria-hidden
          />
        ))}
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
        {allocation.map((a, i) => (
          <li
            key={a.symbol}
            className="flex items-center justify-between gap-2 text-[12px]"
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
          >
            <span className="flex items-center gap-2">
              <span className="size-2 rounded-full" style={{ background: colorAt(i) }} aria-hidden />
              {a.symbol}
            </span>
            <span className="font-mono text-muted-foreground tabular-nums">
              {((a.value / total) * 100).toFixed(1)}%
            </span>
          </li>
        ))}
      </ul>
    </Tile>
  );
}
