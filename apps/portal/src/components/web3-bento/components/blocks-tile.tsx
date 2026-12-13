"use client";

import { useEffect, useState } from "react";
import { Tile } from "./tile";

type Block = { n: number; fill: number; txs: number };

const SEED_BLOCKS: Block[] = Array.from({ length: 42 }, (_, i) => {
  /* rounded: the sin hash amplifies last-bit differences between server and browser */
  const fill = Math.round((0.35 + ((((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1) * 0.65) * 1000) / 1000;
  return { n: 21094290 + i, fill, txs: Math.round(80 + fill * 180) };
});

/** A simulated block every three seconds, drawn as a bar chart of how full each block is. */
export function BlocksTile({ accent, reduced }: Readonly<{ accent: string; reduced: boolean }>) {
  const [blocks, setBlocks] = useState(SEED_BLOCKS);
  const [ago, setAgo] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const next = window.setInterval(() => {
      setBlocks((b) => {
        const fill = 0.3 + Math.random() * 0.7;
        const n = (b.at(-1)?.n ?? 0) + 1;
        return [...b.slice(1), { n, fill, txs: Math.round(80 + fill * 180) }];
      });
      setAgo(0);
    }, 3000);
    const tick = window.setInterval(() => setAgo((a) => a + 1), 1000);
    return () => {
      window.clearInterval(next);
      window.clearInterval(tick);
    };
  }, [reduced]);
  const last = blocks.at(-1);
  if (!last) return null;
  const stats: [string, string][] = [
    ["Avg block", "12.1s"],
    ["Gas used", `${Math.round((blocks.reduce((t, b) => t + b.fill, 0) / blocks.length) * 100)}%`],
    ["Throughput", `${(blocks.slice(-10).reduce((t, b) => t + b.txs, 0) / 120).toFixed(1)} tx/s`],
  ];

  return (
    <Tile
      title="Block stream"
      className="sm:col-span-2 lg:col-span-2 lg:col-start-1 lg:row-start-4"
      action={<span className="font-mono text-[11px] text-muted-foreground">{ago}s ago</span>}
    >
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[22px] font-semibold tabular-nums">#{last.n.toLocaleString("en-US")}</p>
          <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {last.txs} txs · {(last.fill * 100).toFixed(0)}% full
          </p>
        </div>
        <p className="font-mono text-[11px] text-muted-foreground">12s target</p>
      </div>
      <div className="mt-4 flex flex-1 items-end gap-0.75" style={{ minHeight: 64 }} aria-hidden>
        {blocks.map((b, i) => {
          const isLast = i === blocks.length - 1;
          return (
            <span
              key={b.n}
              className="flex-1 rounded-[3px]"
              style={{
                height: `${b.fill * 100}%`,
                background: isLast ? accent : "var(--muted-foreground)",
                opacity: isLast ? 1 : 0.15 + (i / blocks.length) * 0.45,
                animation: isLast && !reduced ? "orbit-pop 500ms cubic-bezier(.3,1.5,.6,1)" : undefined,
                transformOrigin: "bottom",
              }}
            />
          );
        })}
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-3">
        {stats.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-[11px] text-muted-foreground">{k}</dt>
            <dd className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </Tile>
  );
}
