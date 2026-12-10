"use client";

import { ArrowUp } from "lucide-react";

export function Delta({ v, points = false }: Readonly<{ v: number; points?: boolean }>) {
  const down = v < 0;
  const txt = points ? `${Math.abs(v * 100).toFixed(1)} pt` : `${Math.abs(v * 100).toFixed(1)}%`;
  return (
    <span className={`cb-delta ${down ? "is-down" : ""}`}>
      <ArrowUp size={12} strokeWidth={2.4} aria-hidden="true" />
      <span className="sr-only">{down ? "down " : "up "}</span>
      {txt}
    </span>
  );
}
