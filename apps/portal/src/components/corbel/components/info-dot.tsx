"use client";

import { Info } from "lucide-react";

export function InfoDot({ text }: Readonly<{ text: string }>) {
  return (
    <span className="cb-faint inline-grid place-items-center rounded-full" role="note" aria-label={text} title={text}>
      <Info size={14} aria-hidden="true" />
    </span>
  );
}
