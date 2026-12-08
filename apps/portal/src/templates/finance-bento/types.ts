import type { CSSProperties } from "react";

export interface FinanceBentoData {
  /** Month-end balances by asset class, oldest first (24+ months for "All"). */
  history: { date: string; fiat: number; stocks: number; crypto: number }[];
  payments: { name: string; date: string; amount: number }[];
  goals: { name: string; progress: number; target: number }[];
  /** Six months of income and spending, in thousands; the first row is the latest year. */
  cashflow: { months: string[]; income: number[][]; spending: number[][] };
  /** Each asset: share of the crypto pot, 24h change and 7 daily candles [open, high, low, close]. */
  crypto: { name: string; symbol: string; share: number; change: string; ohlc: number[][] }[];
  /** Weekly trading volume, in thousands. */
  stocks: { days: string[]; values: number[] };
  /** Headline changes shown on the crypto and stocks cards. */
  summary?: { crypto24h?: string; stocksWeek?: string };
  /** Free cash and monthly spending used for the runway; derived from fiat when absent. */
  cash?: { free: number; monthlySpend: number };
}

export interface Currency {
  code: string;
  symbol: string;
  /** Multiplier from the data's base currency. */
  rate: number;
}

export interface FinanceBentoProps {
  data: FinanceBentoData;
  title?: string;
  subtitle?: string;
  avatar?: string;
  avatarAlt?: string;
  /** Currencies offered in the switch; the first is the data's base currency. */
  currencies?: Currency[];
  /** The "by vasnev.art" badge under the grid. */
  credit?: boolean;
  className?: string;
  style?: CSSProperties;
}

export type Period = "1M" | "3M" | "1Y" | "All";

export type SeriesPoint = { d: Date; l: string; fiat: number; stocks: number; crypto: number };
