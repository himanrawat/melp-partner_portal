"use client";

import { useEffect, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { Odometer } from "../components/odometer";
import { PillTabs, type PillItem } from "../components/pill-tabs";
import { RiseTitle } from "../components/rise-title";
import { num } from "../lib/format";
import { EXPO } from "../lib/motion";

/** Page title, the glass row of sub-pages for grouped tabs, and the live-shoppers pill. */
export function PageHead({
  title,
  subs,
  subValue,
  subLabel,
  aside,
  onSelect,
}: Readonly<{
  title: string;
  subs?: readonly PillItem<string>[];
  subValue?: string | null;
  subLabel?: string;
  aside?: ReactNode;
  onSelect?: (value: string) => void;
}>) {
  return (
    <div className="mb-5 flex min-h-12 flex-wrap items-center gap-x-[clamp(20px,2.4vw,36px)] gap-y-3 max-md:mb-4">
      <RiseTitle key={title} text={title} />
      {subs && subs.length >= 2 && (
        <motion.div
          key={subLabel}
          className="max-w-full min-w-0 max-md:order-3"
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, ease: EXPO }}
        >
          <PillTabs
            variant="glass"
            label={subLabel ?? title}
            value={subValue ?? null}
            items={subs}
            onSelect={onSelect}
          />
        </motion.div>
      )}
      {aside}
    </div>
  );
}

/** Shoppers right now; the figure drifts a little every few seconds. */
export function LiveShoppers() {
  const [live, setLive] = useState(1284);
  useEffect(() => {
    let seed = 172;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const t = window.setInterval(
      () => setLive((n) => Math.max(1110, Math.min(1490, n + Math.round((rand() - 0.46) * 42)))),
      2600,
    );
    return () => window.clearInterval(t);
  }, []);
  return (
    <div
      className="ml-auto inline-flex h-8.5 items-center gap-1.75 rounded-full bg-(--cb-mint) pr-3.25 pl-3 text-[13.5px] font-semibold text-[#14202a] [.cb[data-palette=mono]:not([data-theme=dark])_&]:shadow-[inset_0_0_0_1px_var(--cb-line)] [.cb[data-palette=mono][data-theme=dark]_&]:bg-(--cb-glass-2) [.cb[data-palette=mono][data-theme=dark]_&]:text-(--cb-text)"
      title="Shoppers on the website and in the two stores right now"
    >
      <span className="cb-ping relative h-1.75 w-1.75 rounded-full bg-current" aria-hidden="true" />
      <Odometer value={live} />
      <span className="sr-only">{num(live)} shoppers live now</span>
      <span className="font-medium max-md:hidden">live now</span>
    </div>
  );
}
