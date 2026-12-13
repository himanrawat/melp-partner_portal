"use client";

import { motion } from "motion/react";
import { Count } from "../../components/corbel/components/count";
import { IN_OUT } from "../../components/corbel/lib/motion";

export function ProgressRing({
  share,
  delay,
  locale = "en-US",
}: Readonly<{
  share: number;
  delay: number;
  locale?: string;
}>) {
  const formatter = new Intl.NumberFormat(locale, { style: "percent" });

  return (
    <span className="relative h-11.5 w-11.5">
      <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="22" cy="22" r="17" fill="none" strokeWidth={5} stroke="var(--cb-well)" />
        <motion.circle
          cx="22"
          cy="22"
          r="17"
          fill="none"
          strokeWidth={5}
          stroke="var(--cb-c3)"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: share }}
          transition={{ duration: 1.4, ease: IN_OUT, delay }}
        />
      </svg>
      <b className="absolute inset-0 grid place-items-center text-[11px] font-semibold">
        <Count value={share} format={formatter.format} duration={1.4} delay={delay} />
      </b>
    </span>
  );
}
