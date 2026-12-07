import type { FinanceBentoData } from "./types";

/* Placeholder figures for previewing the template. Replace with API data. */

/** 36 month-end balances ending November 2026, with a little seeded wobble. */
const history: FinanceBentoData["history"] = Array.from({ length: 36 }, (_, i) => {
  const d = new Date(Date.UTC(2023, 11 + i, 28));
  const wobble = Math.sin(i * 1.3) * 0.04;
  return {
    date: d.toISOString().slice(0, 10),
    fiat: Math.round(38_000 + i * 420 + Math.sin(i * 0.7) * 1_800),
    stocks: Math.round(52_000 * (1 + i * 0.018 + wobble)),
    crypto: Math.round(14_000 * (1 + i * 0.03 + wobble * 3)),
  };
});

const candles = (start: number, drift: number): number[][] =>
  Array.from({ length: 7 }, (_, i) => {
    const open = start * (1 + drift * i + Math.sin(i * 1.9) * 0.02);
    const close = open * (1 + Math.sin(i * 2.3 + 1) * 0.015 + drift);
    return [open, Math.max(open, close) * 1.01, Math.min(open, close) * 0.99, close];
  });

export const financeSample: FinanceBentoData = {
  history,
  payments: [
    { name: "Rent", date: "Dec 1", amount: 2_400 },
    { name: "Car lease", date: "Dec 4", amount: 389 },
    { name: "Insurance", date: "Dec 9", amount: 142 },
  ],
  goals: [
    { name: "Emergency fund", progress: 0.72, target: 25_000 },
    { name: "Home deposit", progress: 0.38, target: 80_000 },
  ],
  cashflow: {
    months: ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"],
    income: [
      [5.8, 6.1, 5.9, 6.4, 6.2, 6.6],
      [5.2, 5.5, 5.3, 5.7, 5.6, 5.9],
      [4.6, 4.9, 4.8, 5.1, 5.0, 5.3],
    ],
    spending: [
      [3.1, 2.8, 3.4, 2.9, 3.2, 3.0],
      [3.4, 3.1, 3.6, 3.2, 3.5, 3.3],
      [3.6, 3.3, 3.8, 3.5, 3.7, 3.6],
    ],
  },
  crypto: [
    { name: "Bitcoin", symbol: "BTC", share: 0.58, change: "+3.1%", ohlc: candles(96_000, 0.006) },
    { name: "Ethereum", symbol: "ETH", share: 0.29, change: "+1.4%", ohlc: candles(3_400, 0.003) },
    { name: "Solana", symbol: "SOL", share: 0.13, change: "−0.8%", ohlc: candles(210, -0.002) },
  ],
  stocks: { days: ["Mon", "Tue", "Wed", "Thu", "Fri"], values: [2.4, 3.1, 1.9, 3.8, 2.7] },
  summary: { crypto24h: "↑ 2.4%", stocksWeek: "↑ 1.8%" },
};
