"use client";

import { type CSSProperties } from "react";
import { Member } from "../types";

export function Avatar({ m, size = 36, ring = false }: Readonly<{ m: Member; size?: number; ring?: boolean }>) {
  return (
    <span
      className="cb-av"
      style={
        {
          ["--h" as string]: String(m.hue),
          width: size,
          height: size,
          fontSize: size <= 28 ? 11 : 12,
          boxShadow: ring ? "0 0 0 2px var(--cb-bg)" : undefined,
        } as CSSProperties
      }
      aria-hidden="true"
    >
      {m.initials}
    </span>
  );
}
