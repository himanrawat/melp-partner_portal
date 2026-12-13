"use client";

import { useEffect, useState } from "react";
import { EASE } from "../lib";
import { Pills, Tile } from "./tile";

type Speed = "Slow" | "Normal" | "Fast";
const MULTIPLIER: Record<Speed, number> = { Slow: 0.85, Normal: 1, Fast: 1.35 };
const R = 62;
const ARC_LENGTH = Math.PI * R;

/** Semicircle gauge with a simulated live gas price. */
export function GasTile({ accent, reduced }: Readonly<{ accent: string; reduced: boolean }>) {
  const [gwei, setGwei] = useState(14.2);
  const [tier, setTier] = useState<Speed>("Normal");
  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(
      () => setGwei((g) => Math.max(4, Math.min(60, g + (Math.random() - 0.5) * 3.2))),
      2200,
    );
    return () => window.clearInterval(id);
  }, [reduced]);

  const value = gwei * MULTIPLIER[tier];
  const t = Math.min(1, value / 60);
  const angle = -90 + t * 180;
  const cost = (value * 21000 * 1e-9 * 3368).toFixed(2);

  return (
    <Tile
      title="Gas"
      className="lg:col-start-4 lg:row-start-1"
      action={<span className="font-mono text-[11px] text-muted-foreground">live</span>}
    >
      <div className="flex flex-1 flex-col items-center justify-center">
        <div className="relative" style={{ width: 150, height: 86 }}>
          <svg width="150" height="86" viewBox="0 0 150 86" aria-hidden>
            <path
              d="M 13 78 A 62 62 0 0 1 137 78"
              fill="none"
              strokeWidth="10"
              strokeLinecap="round"
              style={{ stroke: "var(--muted)" }}
            />
            <path
              d="M 13 78 A 62 62 0 0 1 137 78"
              fill="none"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={ARC_LENGTH}
              style={{
                stroke: accent,
                strokeDashoffset: ARC_LENGTH * (1 - t),
                transition: `stroke-dashoffset 900ms ${EASE}`,
              }}
            />
            <g
              style={{
                transform: `rotate(${angle}deg)`,
                transformOrigin: "75px 78px",
                transition: `transform 900ms ${EASE}`,
              }}
            >
              <line
                x1="75"
                y1="78"
                x2="75"
                y2="30"
                strokeWidth="2.5"
                strokeLinecap="round"
                style={{ stroke: "var(--foreground)" }}
              />
            </g>
            <circle cx="75" cy="78" r="5" style={{ fill: "var(--foreground)" }} />
          </svg>
        </div>
        <p className="mt-2 font-mono text-[26px] leading-none font-semibold tabular-nums">
          {value.toFixed(1)} <span className="text-sm text-muted-foreground">gwei</span>
        </p>
        <p className="mt-1 font-mono text-[11px] text-muted-foreground tabular-nums">≈ ${cost} per transfer</p>
      </div>
      <div className="mt-4 flex justify-center">
        <Pills label="Speed" value={tier} options={["Slow", "Normal", "Fast"]} onChange={setTier} />
      </div>
    </Tile>
  );
}
