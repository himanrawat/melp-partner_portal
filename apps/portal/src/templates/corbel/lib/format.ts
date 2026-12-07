/* ── formatters ─────────────────────────────────────────────────────────── */
export const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
export const money2 = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const moneyK = (n: number) => `$${(n / 1000).toFixed(1)}k`;
export const num = (n: number) => Math.round(n).toLocaleString("en-US");
export const pct = (n: number, d = 0) => `${(n * 100).toFixed(d)}%`;
export const initialsOf = (name: string) =>
  name.replace(/&/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("");
export function relTime(min: number) {
  if (min < 1) return "just now";
  if (min < 60) return `${Math.round(min)} min ago`;
  if (min < 1440) return `${Math.round(min / 60)} h ago`;
  const d = Math.round(min / 1440);
  return d === 1 ? "yesterday" : `${d} days ago`;
}
/* the dashboard is pinned to one day, so every figure and date agrees */
