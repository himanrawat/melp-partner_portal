"use client";

import { useEffect, useState } from "react";
import type { Fmt, Web3Staking } from "../types";

const EPOCH_SECONDS = 6.4 * 60;
const EPOCHS = [0.62, 0.7, 0.58, 0.81, 0.74, 0.9, 0.86, 0.95, 0.88, 1];
const INK = "oklch(0.24 0.06 135)";
const DETAILS: [string, string][] = [
  ["Validator", "#1,204,381"],
  ["Effectiveness", "99.4%"],
  ["Provider", "Lido"],
];

/** Solid accent tile: APY, next-payout countdown and rewards that accrue in real time. */
export function StakingTile({
  staking,
  fmt,
  accent,
  reduced,
}: Readonly<{ staking: Web3Staking; fmt: Fmt; accent: string; reduced: boolean }>) {
  const [rewards, setRewards] = useState(staking.rewards);
  const perSecond = (staking.staked * staking.apy) / 100 / (365 * 24 * 3600);
  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => setRewards((r) => r + perSecond * 0.1), 100);
    return () => window.clearInterval(id);
  }, [reduced, perSecond]);

  const [claimed, setClaimed] = useState(false);
  const [elapsed, setElapsed] = useState(211);
  useEffect(() => {
    const id = window.setInterval(() => setElapsed((e) => (e + 1) % EPOCH_SECONDS), 1000);
    return () => window.clearInterval(id);
  }, []);
  const left = EPOCH_SECONDS - elapsed;
  const payoutLeft = `${Math.floor(left / 60)}m ${String(Math.floor(left % 60)).padStart(2, "0")}s`;
  const payoutPct = (elapsed / EPOCH_SECONDS) * 100;

  return (
    <section
      className="relative flex min-w-0 flex-col overflow-hidden rounded-[26px] p-5 lg:col-start-4 lg:row-span-2 lg:row-start-2"
      style={{ background: accent, color: INK }}
    >
      <header className="flex items-center justify-between">
        <h3 className="text-[13px] font-semibold opacity-75">Staking</h3>
        <span
          className="flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold"
          style={{ background: "oklch(0.24 0.06 135 / 0.12)" }}
        >
          <span className="size-1.5 rounded-full" style={{ background: INK }} aria-hidden />
          <span>Earning</span>
        </span>
      </header>

      <p className="mt-5 font-mono text-[52px] leading-none font-semibold tracking-tighter tabular-nums">
        {staking.apy.toFixed(2)}
        <span className="text-[22px]">%</span>
      </p>
      <p className="mt-1 text-[12px] font-medium opacity-70">
        APY on {staking.staked} {staking.asset}
      </p>

      <div className="mt-5 rounded-2xl p-3" style={{ background: "oklch(0.24 0.06 135 / 0.1)" }}>
        <div className="flex items-baseline justify-between text-[12px] font-semibold">
          <span className="opacity-70">Next payout</span>
          <span className="font-mono tabular-nums">{payoutLeft}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: "oklch(0.24 0.06 135 / 0.14)" }}>
          <div
            className="h-full rounded-full"
            style={{ width: `${payoutPct}%`, background: INK, transition: "width 1s linear" }}
          />
        </div>
      </div>
      <dl className="mt-3 space-y-1.5 text-[12px]">
        {DETAILS.map(([k, v]) => (
          <div key={k} className="flex justify-between">
            <dt className="opacity-70">{k}</dt>
            <dd className="font-mono font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-auto pt-6">
        <p className="text-[12px] font-semibold opacity-70">Rewards so far</p>
        <p className="mt-1 font-mono text-[20px] font-semibold tabular-nums" aria-live="off">
          {rewards.toFixed(8)} <span className="text-[13px]">{staking.asset}</span>
        </p>
        <p className="font-mono text-[12px] tabular-nums opacity-70">≈ {fmt.usd(rewards * staking.usdPrice)}</p>

        <div className="mt-5 flex h-12 items-end gap-1" aria-hidden>
          {EPOCHS.map((e, i) => (
            <span
              key={i}
              className="flex-1 rounded-sm"
              style={{ height: `${e * 100}%`, background: INK, opacity: 0.12 + (i / EPOCHS.length) * 0.5 }}
            />
          ))}
        </div>
        <p className="mt-1.5 font-mono text-[10px] opacity-60">Last 10 epochs</p>

        <button
          type="button"
          onClick={() => setClaimed(true)}
          disabled={claimed}
          className="mt-4 w-full rounded-2xl py-3 text-sm font-semibold transition-transform focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.98]"
          style={{ background: INK, color: accent, opacity: claimed ? 0.6 : 1 }}
        >
          {claimed ? "Claim submitted" : "Claim rewards"}
        </button>
      </div>
    </section>
  );
}
