import type { HomeFigures, HomeSummary, Money } from "@melp/contracts/draft";

/*
 * DEVELOPMENT FIXTURE — never imported by production code. Only the Home dev
 * preview (loaded when NODE_ENV is not "production", its markup marked with
 * DEV_FIXTURE_MARKER) uses it. A fictional partner: every amount, tier name
 * and threshold below is a sample standing in for what GET /home computes
 * from the active commercial rules, not a published term.
 */

const DAY = 86_400_000;
const MONTHS_IN_YEAR = 12;
/** Sample monthly payouts in USD cents, January first: last year, then this year. */
const SAMPLE_LAST_YEAR = [
  96000, 104000, 121000, 118000, 132000, 141000, 156000, 149000, 162000, 171000, 168000, 184000,
] as const;
const SAMPLE_THIS_YEAR = [
  172000, 188000, 214000, 198000, 236000, 252000, 241000, 268000, 305000, 276000, 352000, 330000,
] as const;

const usd = (cents: number): Money => ({ amountMinor: String(cents), currency: "USD" });

/** A year's sample payouts, null for months that have not ended by `now`. */
function year(now: Date, back: number, cents: readonly number[]) {
  const y = now.getUTCFullYear() - back;
  const ended = back > 0 ? MONTHS_IN_YEAR : now.getUTCMonth();
  const months = cents.map((c, i) => (i < ended ? usd(c) : null));
  const paid = cents.slice(0, ended).reduce((a, b) => a + b, 0);
  return { year: y, months, paid: usd(paid) };
}

/** Sample figures for one range; `scale` makes the longer ranges larger. */
function figures(scale: number, trend: readonly number[]): HomeFigures {
  const n = (x: number) => Math.round(x * scale);
  return {
    openDeals: { value: n(7), previous: n(5), trend: trend.slice(-6).map((t) => Math.round(t * n(7))) },
    pipeline: { value: usd(n(8_640_000)), previous: usd(n(7_120_000)), trend: [...trend] },
    eligible: { value: usd(352000), held: usd(118000) },
    winRate: { value: 0.58, previous: 0.52, trend: trend.map((t) => t * 0.6) },
    dealMix: {
      stages: [
        { stage: "with_melp", count: n(3) },
        { stage: "protected", count: n(4) },
        { stage: "won", count: n(5) },
        { stage: "lost", count: n(2) },
      ],
      previousTotal: n(11),
    },
  };
}

/** A set-up partner's Home summary, dated relative to `now`. */
export function sampleHome(now: Date): HomeSummary {
  const day = (days: number) => new Date(now.getTime() + days * DAY).toISOString().slice(0, 10);
  return {
    figures: {
      "30d": figures(1, [0.42, 0.55, 0.5, 0.68, 0.74, 0.81, 0.77, 0.9, 0.86, 1]),
      "90d": figures(2.6, [0.5, 0.46, 0.62, 0.58, 0.7, 0.66, 0.78, 0.84, 0.8, 0.95]),
      "12m": figures(9.4, [0.3, 0.38, 0.45, 0.5, 0.56, 0.62, 0.68, 0.74, 0.86, 1]),
    },
    earnings: {
      years: [year(now, 1, SAMPLE_LAST_YEAR), year(now, 0, SAMPLE_THIS_YEAR)],
      eligible: usd(352000),
      held: usd(118000),
      nextPayoutOn: day(19),
    },
    tier: {
      current: "Registered (sample)",
      next: "Select (sample)",
      progress: 0.64,
      previousProgress: 0.58,
      reviewOn: day(84),
      criteria: [
        { id: "revenue", current: usd(2_140_000), target: usd(3_000_000) },
        { id: "won_deals", current: 4, target: 6 },
        { id: "certified_people", current: 2, target: 3 },
      ],
    },
    refreshedAt: new Date(now.getTime() - 4 * 60_000).toISOString(),
  };
}
