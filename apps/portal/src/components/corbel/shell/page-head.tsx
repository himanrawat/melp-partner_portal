"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Odometer } from "../components/odometer";
import { PillTabs } from "../components/pill-tabs";
import { RiseTitle } from "../components/rise-title";
import { PAGES, SUBS, TITLES, tabOf, type View } from "../data/navigation";
import { num } from "../lib/format";
import { EXPO } from "../lib/motion";

/** Page title, the glass row of sub-pages for grouped tabs, and the live-shoppers pill. */
export function PageHead({ view, onGo }: Readonly<{ view: View; onGo: (v: View) => void }>) {
  const curTab = tabOf(view);
  const subs = curTab ? SUBS[curTab] : undefined;
  return (
    <div className="mb-5 flex min-h-12 flex-wrap items-center gap-x-[clamp(20px,2.4vw,36px)] gap-y-3 max-md:mb-4">
      <RiseTitle key={view} text={TITLES[view]} />
      {subs && (
        <motion.div key={`sub-${curTab}`} className="min-w-0 max-w-full max-md:order-3" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, ease: EXPO }}>
          <PillTabs<View> variant="glass" label="In this section" value={view} onSelect={onGo} items={subs.map((x) => ({ id: x.id, label: x.label, locked: PAGES[x.id].full }))} />
        </motion.div>
      )}
      <LiveShoppers />
    </div>
  );
}

/** Shoppers right now; the figure drifts a little every few seconds. */
function LiveShoppers() {
  const [live, setLive] = useState(1284);
  useEffect(() => {
    let seed = 172;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const t = window.setInterval(() => setLive((n) => Math.max(1110, Math.min(1490, n + Math.round((rand() - 0.46) * 42)))), 2600);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div
      className="ml-auto inline-flex h-[34px] items-center gap-[7px] rounded-full bg-[var(--cb-mint)] pl-3 pr-[13px] text-[13.5px] font-semibold text-[#14202a] [.cb[data-palette=mono][data-theme=dark]_&]:bg-[var(--cb-glass-2)] [.cb[data-palette=mono][data-theme=dark]_&]:text-[var(--cb-text)] [.cb[data-palette=mono]:not([data-theme=dark])_&]:shadow-[inset_0_0_0_1px_var(--cb-line)]"
      title="Shoppers on the website and in the two stores right now"
    >
      <span className="cb-ping relative h-[7px] w-[7px] rounded-full bg-current" aria-hidden="true" />
      <Odometer value={live} />
      <span className="sr-only">{num(live)} shoppers live now</span>
      <span className="font-medium max-md:hidden">live now</span>
    </div>
  );
}
