import type { Currency, FinanceBentoData, Period, SeriesPoint } from "./types";

export const ACCENT = "#E8FF1F";
export const T2 = "rgba(255,255,255,.56)";
export const T3 = "rgba(255,255,255,.38)";
export const HAIR = "rgba(255,255,255,.14)";
export const ASSET_COLOR = { fiat: "#FFFFFF", stocks: "#A9B2FF", crypto: "#FFB37A" } as const;
export type Asset = keyof typeof ASSET_COLOR;

/** Card backgrounds: a vertical gradient with a dark blurred core. */
export const GRADIENT = {
  blue: { top: "#b9a6ff", base: "#2e43ff", bottom: "#6d7dff", core: "#05082a" },
  graph: { top: "#9a9aa8", base: "#3a3a44", bottom: "#55555f", core: "#060608" },
  pink: { top: "#ffb3d6", base: "#ff2a85", bottom: "#ff6aa8", core: "#3a031c" },
  copper: { top: "#f6bf96", base: "#c2683a", bottom: "#dc8a5c", core: "#1d0b05" },
  green: { top: "#a6e8c8", base: "#36956f", bottom: "#58b58c", core: "#061d15" },
  lime: { top: "#f4ffb8", base: "#a3c400", bottom: "#c9e03a", core: "#121700" },
} as const;
export type GradientName = keyof typeof GRADIENT;

export const DEFAULT_CURRENCIES: Currency[] = [
  { code: "USD", symbol: "$", rate: 1 },
  { code: "EUR", symbol: "€", rate: 0.92 },
];

export const PERIODS: Period[] = ["1M", "3M", "1Y", "All"];
export const PERIOD_CHANGE: Record<Period, string> = {
  "1M": "this month",
  "3M": "in 3 months",
  "1Y": "this year",
  All: "in 3 years",
};
export const PERIOD_SPAN: Record<Period, string> = {
  "1M": "last month",
  "3M": "last 3 months",
  "1Y": "last 12 months",
  All: "last 3 years",
};

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const total = (p: { fiat: number; stocks: number; crypto: number }) => p.fiat + p.stocks + p.crypto;
export const polar = (r: number, deg: number): [number, number] => [
  r * Math.cos((deg * Math.PI) / 180),
  r * Math.sin((deg * Math.PI) / 180),
];

export type MoneyFormat = (v: number, opts?: { dec?: number; compact?: boolean }) => string;

/** Formats a base-currency amount in the chosen currency. */
export function moneyFormatter(c: Currency): MoneyFormat {
  return (v, { dec = 0, compact = false } = {}) => {
    const x = v * c.rate;
    if (compact && Math.abs(x) >= 1000) return c.symbol + (x / 1000).toFixed(Math.abs(x) >= 10000 ? 0 : 1) + "K";
    return (
      (x < 0 ? "−" : "") +
      c.symbol +
      Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec })
    );
  };
}

/** Smooth path through points (Catmull-Rom as cubic Béziers); `move=false` continues the current path. */
export function smoothPath(P: [number, number][], move = true): string {
  const first = P[0];
  if (!first) return "";
  let d = (move ? "M" : "L") + `${first[0]},${first[1]}`;
  for (let i = 0; i < P.length - 1; i++) {
    const p1 = P[i]!,
      p2 = P[i + 1]!,
      p0 = P[i - 1] ?? p1,
      p3 = P[i + 2] ?? p2,
      k = 0.17;
    d += `C${p1[0] + (p2[0] - p0[0]) * k},${p1[1] + (p2[1] - p0[1]) * k} ${p2[0] - (p3[0] - p1[0]) * k},${p2[1] - (p3[1] - p1[1]) * k} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/**
 * The points for a period: month ends for 1Y and All; for 1M and 3M, weekly
 * points interpolated between the last month ends with a little texture.
 */
export function buildSeries(history: FinanceBentoData["history"], period: Period): SeriesPoint[] {
  const H = history.map((h) => ({ d: new Date(h.date), fiat: h.fiat, stocks: h.stocks, crypto: h.crypto }));
  if (period === "All")
    return H.map((h) => ({ ...h, l: h.d.toLocaleDateString("en-US", { month: "short", year: "2-digit" }) }));
  if (period === "1Y")
    return H.slice(-12).map((h) => ({ ...h, l: h.d.toLocaleDateString("en-US", { month: "short" }) }));
  const last = H[H.length - 1];
  if (!last || H.length < 2) return [];
  const n = period === "3M" ? 13 : 5;
  const src = H.slice(period === "3M" ? -4 : -2);
  const out: SeriesPoint[] = [];
  for (let k = 0; k < n; k++) {
    const f = (k / (n - 1)) * (src.length - 1);
    const i = Math.min(src.length - 2, Math.floor(f));
    const t = f - i,
      a = src[i]!,
      b = src[i + 1]!,
      w = Math.sin(k * 1.7) * 0.012;
    const d = new Date(last.d.getTime() - (n - 1 - k) * 7 * 864e5);
    out.push({
      d,
      l: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      fiat: (a.fiat + (b.fiat - a.fiat) * t) * (1 + w * 0.3),
      stocks: (a.stocks + (b.stocks - a.stocks) * t) * (1 + w),
      crypto: (a.crypto + (b.crypto - a.crypto) * t) * (1 + w * 2.4),
    });
  }
  return out;
}
