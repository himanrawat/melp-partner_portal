import type { HomeFigures, Money, OnboardingResponse, TierCriterion } from "@melp/contracts/draft";

/** How Home treats a partner: still joining (onboarding home) or established (the dashboard). */
export type HomeStage = "joining" | "established";

/**
 * A partner is established once Melp has approved them: the application,
 * for roles that onboard (`onboarding` is their record; null while it is not
 * known), or the account, for roles that don't (`onboarding` undefined).
 * Later gates (agreement, verification, training) do not hold the dashboard
 * back; Home then shows a "Continue setup" button with a dot instead.
 */
export function homeStage(approval: string, onboarding: OnboardingResponse | null | undefined): HomeStage {
  if (onboarding === undefined) return approval === "approved" ? "established" : "joining";
  return onboarding?.application.status === "approved" ? "established" : "joining";
}

/** The change from `previous` to `value`, relative (0.25 = up 25%); null when there was nothing before to compare with. */
export function relativeChange(value: number, previous: number): number | null {
  if (previous === 0) return null;
  return (value - previous) / previous;
}

/**
 * An amount as a plain number of minor units, only for sizing chart marks
 * relative to each other; never shown (formatMoney shows amounts exactly).
 */
export function chartSize(money: Money): number {
  return Number(money.amountMinor);
}

/** Each value as a share of the largest, for bar heights; all zero when every value is zero. */
export function shares(values: readonly number[]): readonly number[] {
  const max = Math.max(0, ...values);
  return values.map((v) => (max === 0 ? 0 : v / max));
}

/** How far a tier criterion is toward its threshold, capped at the whole. */
export function criterionShare(criterion: TierCriterion): number {
  const [current, target] =
    criterion.id === "revenue"
      ? [chartSize(criterion.current), chartSize(criterion.target)]
      : [criterion.current, criterion.target];
  if (target <= 0) return 1;
  return Math.min(1, current / target);
}

/** Eligible earnings as a share of eligible and held together; zero when there is neither. */
export function eligibleShare(figures: HomeFigures): number {
  const eligible = chartSize(figures.eligible.value);
  const total = eligible + chartSize(figures.eligible.held);
  return total === 0 ? 0 : eligible / total;
}

/** The criterion furthest from its threshold: what to work on next. */
export function weakestCriterion(criteria: readonly TierCriterion[]): TierCriterion | undefined {
  return criteria.reduce<TierCriterion | undefined>(
    (low, c) => (low === undefined || criterionShare(c) < criterionShare(low) ? c : low),
    undefined,
  );
}

/** Round steps for a chart's top line, so axis labels read as round amounts. */
const NICE_STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10] as const;
/** Room above the tallest bar, so its tooltip and cap stay inside the plot (the template's ratio). */
const HEADROOM = 1.1;

/** The chart's top value: the first round number above `value` with some headroom; 1 for an empty chart. */
export function niceMax(value: number): number {
  const target = value * HEADROOM;
  if (target <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(target));
  const step = NICE_STEPS.find((n) => n * exp >= target) ?? 10;
  return step * exp;
}

/** A chart value (minor units) back as money, for axis and average labels; rounded on purpose. */
export function moneyFromUnits(units: number, currency: string): Money {
  return { amountMinor: String(Math.max(0, Math.round(units))), currency };
}

/** Each stage's share of the whole, for the donut; all zero when there are no deals. */
export function stageShares(counts: readonly number[]): readonly number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  return counts.map((c) => (total === 0 ? 0 : c / total));
}
