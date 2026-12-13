"use client";

/*
 * Web3 Bento (21st.dev, romanvasnev/web3-bento), split into one file per tile.
 * Every tile takes its data through props; the defaults are the sample data.
 */

import { cn } from "../shared/cn";
import { usePrefersReducedMotion } from "../shared/hooks";
import { ActivityTile } from "./components/activity-tile";
import { AllocationTile } from "./components/allocation-tile";
import { BlocksTile } from "./components/blocks-tile";
import { CardsTile } from "./components/cards-tile";
import { ChartTile } from "./components/chart-tile";
import { GasTile } from "./components/gas-tile";
import { HeroTile } from "./components/hero-tile";
import { LiquidityTile } from "./components/liquidity-tile";
import { StakingTile } from "./components/staking-tile";
import { useFormatter } from "./lib";
import { sampleCards, web3Sample } from "./sample-data";
import type { Web3BentoProps } from "./types";

export function Web3Bento({
  account = web3Sample.account,
  network = web3Sample.network,
  history = web3Sample.history,
  benchmark = web3Sample.benchmark,
  allocation = web3Sample.allocation,
  staking = web3Sample.staking,
  liquidity = web3Sample.liquidity,
  activity = web3Sample.activity,
  cards,
  accent = "oklch(0.89 0.2 128)",
  accent2 = "oklch(0.74 0.12 300)",
  locale = "en-US",
  className,
}: Readonly<Web3BentoProps>) {
  const reduced = usePrefersReducedMotion();
  const fmt = useFormatter(locale);

  return (
    <div className={cn("w-full max-w-280", className)}>
      <style>{`@keyframes orbit-pop { 0% { transform: scaleY(0) } 100% { transform: scaleY(1) } }`}</style>

      <nav className="mb-3 flex flex-wrap items-center justify-end gap-3 px-1" aria-label="Dashboard">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-[12px] font-medium">
            <span className="size-2 rounded-full" style={{ background: accent }} aria-hidden />
            {network}
          </span>
          <span className="rounded-full bg-foreground px-3 py-1.5 font-mono text-[12px] font-semibold text-background">
            {account}
          </span>
        </div>
      </nav>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <HeroTile account={account} history={history} fmt={fmt} accent={accent} accent2={accent2} reduced={reduced} />
        <CardsTile reduced={reduced} cards={cards ?? sampleCards(accent)} />
        <GasTile accent={accent} reduced={reduced} />
        <ChartTile history={history} benchmark={benchmark} fmt={fmt} accent={accent} reduced={reduced} />
        <AllocationTile allocation={allocation} fmt={fmt} accent={accent} accent2={accent2} />
        <StakingTile staking={staking} fmt={fmt} accent={accent} reduced={reduced} />
        <LiquidityTile lp={liquidity} fmt={fmt} accent={accent} accent2={accent2} reduced={reduced} />
        <BlocksTile accent={accent} reduced={reduced} />
        <ActivityTile activity={activity} accent={accent} accent2={accent2} />
      </div>
    </div>
  );
}
