import type { ReactNode } from "react";

export interface Web3Allocation {
  symbol: string;
  value: number;
}

export interface Web3Activity {
  id: string;
  kind: "swap" | "bridge" | "stake" | "mint" | "receive";
  title: string;
  detail: string;
  amount: string;
  status: "confirmed" | "pending" | "failed";
  time: string;
}

export interface Web3Card {
  id: string;
  /** Card name, shown when no logo is passed. */
  label: string;
  last4: string;
  holder?: string;
  expiry?: string;
  balance?: string;
  /** Payment network logo (pass the official SVG of Visa, Mastercard, PayPal …). */
  logo?: ReactNode;
  /** Base colour of the card face. */
  color: string;
  /** Second colour of the gradient. */
  color2: string;
  /** Text colour on the card. */
  ink: string;
}

export interface Web3Staking {
  asset: string;
  staked: number;
  apy: number;
  rewards: number;
  usdPrice: number;
}

export interface Web3Liquidity {
  pair: string;
  fee: string;
  min: number;
  max: number;
  price: number;
  fees: number;
}

export interface Web3BentoProps {
  /** ENS name or short address shown in the greeting. */
  account?: string;
  network?: string;
  /** Portfolio value, oldest to newest, one point per day (at least 30). */
  history?: number[];
  /** Benchmark (e.g. ETH price) on the same scale and length as history. */
  benchmark?: number[];
  allocation?: Web3Allocation[];
  staking?: Web3Staking;
  liquidity?: Web3Liquidity;
  activity?: Web3Activity[];
  /** Cards in the stack, back to front. */
  cards?: Web3Card[];
  /** Main accent (default lime) and secondary accent (default lilac). */
  accent?: string;
  accent2?: string;
  locale?: string;
  className?: string;
}

export type Fmt = { usd: (v: number, d?: number) => string; num: (v: number, d?: number) => string };
