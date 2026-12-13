import { z } from "zod";
import { MoneySchema } from "./quotes.js";

/*
 * DRAFT — GET /home (docs/PHASES.md Phase 1, API row "GET /home, GET /actions";
 * built in B-1). The figures Home charts for a partner that is set up: key
 * figures and the deal mix for each range against the range before, paid
 * earnings per month for this year and last, and tier progress. The UI track builds against this
 * shape with fixtures; until the endpoint exists, Home says the figures are
 * not connected and shows no number. Not part of the published OpenAPI document.
 *
 * Every value is computed by the API from the active commercial rules (tier
 * thresholds, payout minimum, refund hold); the portal shows them and never
 * computes them.
 */

const Timestamp = z.iso.datetime({ offset: true });
const Day = z.iso.date();
const Share = z.number().min(0).max(1);
/** Most points a trend carries, kept short enough to draw as a mini chart. */
const MAX_TREND_POINTS = 12;
const MONTHS_IN_YEAR = 12;
/** The earnings chart compares this year with the one before. */
const MAX_YEARS = 2;

/** The ranges Home's figures cover, each compared with the range before it. */
export const HomeRangeSchema = z.enum(["30d", "90d", "12m"]);
export type HomeRange = z.infer<typeof HomeRangeSchema>;

/** Where the partner's deals stand, for the deal-mix chart. */
export const DealStageSchema = z.enum(["with_melp", "protected", "won", "lost"]);
export type DealStage = z.infer<typeof DealStageSchema>;

/** A count this period and last, with one point per week for its mini chart (oldest first). */
const CountFigureSchema = z.strictObject({
  value: z.int().min(0),
  previous: z.int().min(0),
  trend: z.array(z.int().min(0)).max(MAX_TREND_POINTS),
});

/** An amount this period and last. The trend is its shape only (relative, oldest first), never shown as figures. */
const MoneyFigureSchema = z.strictObject({
  value: MoneySchema,
  previous: MoneySchema,
  trend: z.array(Share).max(MAX_TREND_POINTS),
});

/** A share of decided deals this period and last, with one point per week. */
const ShareFigureSchema = z.strictObject({
  value: Share,
  previous: Share,
  trend: z.array(Share).max(MAX_TREND_POINTS),
});

export const HomeFiguresSchema = z.strictObject({
  /** Registered deals with Melp or protected. */
  openDeals: CountFigureSchema,
  /** First-year value of open and protected deals. */
  pipeline: MoneyFigureSchema,
  /** Earnings past the refund hold and above the payout minimum. */
  eligible: z.strictObject({ value: MoneySchema, held: MoneySchema }),
  /** Won deals as a share of decided ones. */
  winRate: ShareFigureSchema,
  /** Deals touched in the range, by where they stand; previousTotal is the range before. */
  dealMix: z.strictObject({
    stages: z.array(z.strictObject({ stage: DealStageSchema, count: z.int().min(0) })),
    previousTotal: z.int().min(0),
  }),
});
export type HomeFigures = z.infer<typeof HomeFiguresSchema>;

export const EarningsSummarySchema = z.strictObject({
  /** Paid per calendar month, January first, oldest year first; null for a month that has not ended yet. */
  years: z
    .array(
      z.strictObject({
        year: z.int().min(2000),
        months: z.array(MoneySchema.nullable()).length(MONTHS_IN_YEAR),
        paid: MoneySchema,
      }),
    )
    .min(1)
    .max(MAX_YEARS),
  eligible: MoneySchema,
  held: MoneySchema,
  /** The next payout run, from the payout policy; null when nothing is eligible. */
  nextPayoutOn: Day.nullable(),
});
export type EarningsSummary = z.infer<typeof EarningsSummarySchema>;

/** One requirement of the next tier: where the partner is and the threshold, from the tier rule version. */
export const TierCriterionSchema = z.discriminatedUnion("id", [
  z.strictObject({ id: z.literal("revenue"), current: MoneySchema, target: MoneySchema }),
  z.strictObject({ id: z.literal("won_deals"), current: z.int().min(0), target: z.int().positive() }),
  z.strictObject({ id: z.literal("certified_people"), current: z.int().min(0), target: z.int().positive() }),
]);
export type TierCriterion = z.infer<typeof TierCriterionSchema>;

export const TierProgressSchema = z.strictObject({
  /** Tier names are admin-configured program data, shown as sent. */
  current: z.string().min(1),
  /** Null at the top tier. */
  next: z.string().min(1).nullable(),
  /** How far along the way to `next` the partner is, as the API weighs the criteria. */
  progress: Share,
  /** Progress at the last review, for the change badge; null before the first review. */
  previousProgress: Share.nullable(),
  reviewOn: Day,
  criteria: z.array(TierCriterionSchema),
});
export type TierProgress = z.infer<typeof TierProgressSchema>;

export const HomeSummarySchema = z.strictObject({
  figures: z.strictObject({ "30d": HomeFiguresSchema, "90d": HomeFiguresSchema, "12m": HomeFiguresSchema }),
  earnings: EarningsSummarySchema,
  /** Null while the program has no tiers for this partner's track. */
  tier: TierProgressSchema.nullable(),
  refreshedAt: Timestamp,
});
export type HomeSummary = z.infer<typeof HomeSummarySchema>;
