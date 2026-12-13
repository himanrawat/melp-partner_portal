"use client";

import { useId, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { ArrowUp, ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { HomeFigures, HomeRange, HomeSummary, TierCriterion, TierProgress } from "@melp/contracts/draft";
import { Count } from "../../components/corbel/components/count";
import { InfoDot } from "../../components/corbel/components/info-dot";
import { Land } from "../../components/corbel/components/land";
import { GAP } from "../../components/corbel/dashboard/donut";
import { Gauge } from "../../components/corbel/dashboard/gauge";
import { Equaliser, MiniBars, MiniRing } from "../../components/corbel/dashboard/kpi-charts";
import { BACK, EXPO, IN_OUT } from "../../components/corbel/lib/motion";
import { HREF } from "../../components/shell/nav";
import { Link } from "../../i18n/navigation";
import { formatMoneyCompact } from "../format/money";
import { useDateFormat } from "../format/use-date-format";
import { EarningsChart } from "./earnings-chart";
import { chartSize, eligibleShare, relativeChange, stageShares, weakestCriterion } from "./home-model";

/*
 * Home's dashboard for an established partner, built as the Corbel template
 * dashboard (components/corbel/dashboard/dashboard-view.tsx): the KPI row,
 * the dark gauge card beside the big bar chart, then a wide card beside the
 * donut. Every widget takes GET /home's summary (draft contract home.ts), or
 * null while that source is not connected: then each says so and shows no
 * figure (PRODUCT.md principle 3).
 */

type Summary = HomeSummary | null;
type Tone = "sky" | "mint" | "lemon" | "coral";

const whole = (n: number) => String(Math.round(n));
const CHART_DELAY = 0.45;
const TONES: readonly Tone[] = ["sky", "mint", "lemon", "coral"];

/** A change against the range before, said in words for screen readers and never by colour alone. */
function Change({ value, points = false }: Readonly<{ value: number | null; points?: boolean }>) {
  const t = useTranslations("Home");
  const locale = useLocale();
  if (value === null) return null;
  const size = Math.abs(value);
  const amount = points
    ? t("changePoints", { value: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(size * 100) })
    : new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(size);
  const down = value < 0;
  return (
    <span className={`cb-delta ${down ? "is-down" : ""}`}>
      <ArrowUp size={12} strokeWidth={2.4} aria-hidden="true" />
      <span className="sr-only">{down ? t("changeDown") : t("changeUp")}</span>
      {amount}
    </span>
  );
}

/** The template's spark line (kpi-charts Spark), drawn from a trend instead of the demo data. */
function SparkLine({ values, delay }: Readonly<{ values: readonly number[]; delay: number }>) {
  const id = useId().replaceAll(":", "");
  if (values.length < 2) return null;
  const lo = Math.min(...values) * 0.9;
  const span = Math.max(...values) - lo || 1;
  const step = 76 / (values.length - 1);
  const xy = values.map((v, i) => [4 + i * step, 34 - ((v - lo) / span) * 28] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const end = xy.at(-1) ?? [80, 20];
  return (
    <svg aria-hidden="true" viewBox="0 0 84 40" className="h-10 w-21 overflow-visible">
      <defs>
        <linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--cb-c1)", stopOpacity: 0.28 }} />
          <stop offset="1" style={{ stopColor: "var(--cb-c1)", stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <motion.path
        d={`${line} L80 40 L4 40 Z`}
        fill={`url(#${id}g)`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8, delay: delay + 0.6 }}
      />
      <motion.path
        d={line}
        fill="none"
        stroke="var(--cb-c1)"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.3, ease: IN_OUT, delay }}
      />
      <motion.circle
        cx={end[0]}
        cy={end[1]}
        r={3.2}
        fill="var(--cb-surface)"
        stroke="var(--cb-c1)"
        strokeWidth={2.2}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: 0.5, ease: BACK, delay: delay + 1.15 }}
      />
    </svg>
  );
}

type TileProps = Readonly<{
  i: number;
  tone: Tone;
  label: string;
  tip: string;
  /** The figure, or null while the source is not connected. */
  value: ReactNode | null;
  /** The line under the figure: the change and comparison, or why there is no figure. */
  note: ReactNode;
  chart: ReactNode;
  more: Readonly<{ href: string; label: string }>;
}>;

/** One key figure, as the template's KpiTile with a link instead of a button. */
function FigureTile({ i, tone, label, tip, value, note, chart, more }: TileProps) {
  return (
    <motion.article
      className={`cb-tile cb-${tone} grid min-w-0 gap-3 px-5 pt-4.5 pb-4 max-sm:gap-2 max-sm:p-3.5`}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: EXPO, delay: 0.27 + i * 0.08 }}
      whileHover={{ y: -3, transition: { duration: 0.45, ease: EXPO } }}
    >
      <h2 className="cb-muted flex items-center gap-1.5 text-[12.5px] font-semibold">
        {label} <InfoDot text={tip} />
      </h2>
      <div className="flex items-end justify-between gap-3">
        <div className="grid min-w-0 gap-2">
          <p className="text-[26px] leading-[1.1] font-semibold tracking-tight whitespace-nowrap max-sm:text-[22px]">
            {value ?? "—"}
          </p>
          <p className="cb-faint flex flex-wrap items-center gap-1.5 text-[12.5px]">{note}</p>
        </div>
        {value !== null && (
          <div className="flex h-11 w-21 flex-none items-end justify-end max-sm:hidden" aria-hidden="true">
            {chart}
          </div>
        )}
      </div>
      <Link
        href={more.href}
        className="cb-muted inline-flex w-full items-center gap-1.5 border-t border-dashed border-(--cb-line-2) pt-2.5 text-start text-[12.5px] font-semibold underline decoration-(--cb-line-2) underline-offset-[3px] hover:decoration-current max-sm:text-xs"
      >
        {more.label}
      </Link>
    </motion.article>
  );
}

/** The template's KPI row; deal figures only for roles that open Deals, earnings only for roles that open Earnings. */
export function FigureTiles({
  figures,
  range,
  deals,
  earnings,
}: Readonly<{ figures: HomeFigures | null; range: HomeRange; deals: boolean; earnings: boolean }>) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const f = figures;
  const compare = (change: ReactNode) =>
    f ? (
      <>
        {change}
        <span className="max-sm:hidden">{t(`compare_${range}`)}</span>
      </>
    ) : (
      t("figuresNotConnected")
    );
  const seeDeals = { href: HREF.deals, label: t("seeDeals") };
  const tiles: (Omit<TileProps, "i" | "tone"> & { id: string })[] = [];
  if (deals) {
    tiles.push(
      {
        id: "open",
        label: t("fig_openDeals"),
        tip: t("fig_openDealsTip"),
        more: seeDeals,
        value: f ? <Count value={f.openDeals.value} format={whole} duration={1.3} delay={CHART_DELAY} /> : null,
        note: compare(f && <Change value={relativeChange(f.openDeals.value, f.openDeals.previous)} />),
        chart: f && <MiniBars values={f.openDeals.trend.slice(-3)} delay={CHART_DELAY} />,
      },
      {
        id: "pipeline",
        label: t("fig_pipeline"),
        tip: t("fig_pipelineTip"),
        more: seeDeals,
        value: f ? formatMoneyCompact(locale, f.pipeline.value) : null,
        note: compare(
          f && <Change value={relativeChange(chartSize(f.pipeline.value), chartSize(f.pipeline.previous))} />,
        ),
        chart: f && <SparkLine key={range} values={f.pipeline.trend.slice(-8)} delay={CHART_DELAY} />,
      },
    );
  }
  if (earnings) {
    tiles.push({
      id: "eligible",
      label: t("fig_eligible"),
      tip: t("fig_eligibleTip"),
      more: { href: HREF.earnings, label: t("seeEarnings") },
      value: f ? formatMoneyCompact(locale, f.eligible.value) : null,
      note: f
        ? t("fig_eligibleHeld", { amount: formatMoneyCompact(locale, f.eligible.held) })
        : t("figuresNotConnected"),
      chart: f && <MiniRing share={eligibleShare(f)} delay={CHART_DELAY} locale={locale} />,
    });
  }
  if (deals) {
    tiles.push({
      id: "win",
      label: t("fig_winRate"),
      tip: t("fig_winRateTip"),
      more: seeDeals,
      value: f ? new Intl.NumberFormat(locale, { style: "percent" }).format(f.winRate.value) : null,
      note: compare(f && <Change value={f.winRate.value - f.winRate.previous} points />),
      chart: f && <Equaliser values={f.winRate.trend} delay={CHART_DELAY} />,
    });
  }
  if (tiles.length === 0) return null;
  return (
    <section
      aria-label={t("figuresTitle")}
      className="col-span-12 grid grid-cols-2 gap-4 max-sm:gap-2.5 @[760px]:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]"
    >
      {tiles.map(({ id, ...tile }, i) => (
        <FigureTile key={id} i={i} tone={TONES[i % TONES.length] ?? "mint"} {...tile} />
      ))}
    </section>
  );
}

function criterionValue(c: TierCriterion, locale: string): string {
  if (c.id === "revenue") return `${formatMoneyCompact(locale, c.current)} / ${formatMoneyCompact(locale, c.target)}`;
  const n = new Intl.NumberFormat(locale);
  return `${n.format(c.current)} / ${n.format(c.target)}`;
}

/** The note under the gauge: the tier step as a headline, what to work on next as the sentence. */
function TierNote({ tier }: Readonly<{ tier: TierProgress }>) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const fmt = useDateFormat();
  const weakest = weakestCriterion(tier.criteria);
  const review = t("tierReview", { date: fmt.calendarDay(tier.reviewOn) });
  if (tier.next === null) {
    return (
      <>
        <h3 className="text-sm font-semibold">{tier.current}</h3>
        <p className="cb-muted text-[12.5px]">
          {t("tierTop")} {review}
        </p>
      </>
    );
  }
  return (
    <>
      <h3 className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
        {tier.current}
        <ChevronRight size={15} className="rtl:-scale-x-100" aria-hidden="true" />
        <span className="sr-only">{t("tierTo")}</span>
        {tier.next}
      </h3>
      <p className="cb-muted text-[12.5px]">
        {weakest && t("tierFocus", { criterion: t(`crit_${weakest.id}`), value: criterionValue(weakest, locale) })}{" "}
        {review}
      </p>
    </>
  );
}

/** The template's dark "Sales performance" card, for tier progress. */
export function TierCard({ summary, className = "" }: Readonly<{ summary: Summary; className?: string }>) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const tier = summary?.tier ?? null;
  const percent = new Intl.NumberFormat(locale, { style: "percent" });
  let note: ReactNode = <p className="cb-muted text-[12.5px]">{t("figuresNotConnected")}</p>;
  if (summary && tier === null) note = <p className="cb-muted text-[12.5px]">{t("tierNone")}</p>;
  if (tier) note = <TierNote tier={tier} />;
  const previous = tier?.previousProgress ?? null;
  const scoreD = tier && previous !== null ? Math.round((tier.progress - previous) * 100) : undefined;
  return (
    <Land
      i={1}
      className={`cb-ocean col-span-12 flex flex-col p-5 max-sm:p-4 @[700px]:grid @[700px]:grid-cols-2 @[700px]:items-center @[700px]:gap-x-6 @[1100px]:flex ${className}`}
      label={t("tierHeading")}
    >
      <header className="mb-3.5 flex min-h-8 items-center @[700px]:col-span-2">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          {t("tierHeading")} <InfoDot text={t("tierTip")} />
        </h2>
      </header>
      <Gauge
        score={(tier?.progress ?? 0) * 100}
        scoreD={scoreD}
        format={(x) => (tier ? percent.format(x / 100) : "—")}
        unit={tier?.next ? t("tierUnit", { tier: tier.next }) : t("tierHeading")}
        label={tier?.next ? t("tierProgress", { value: percent.format(tier.progress), tier: tier.next }) : undefined}
      />
      <div className="flex flex-col @[1100px]:contents">
        <div className="mt-4 grid gap-1">{note}</div>
        <Link
          href={HREF.deals}
          className="mt-auto inline-flex items-center gap-1.5 self-start pt-3.5 text-[12.5px] font-semibold underline decoration-(--cb-line-2) underline-offset-[3px] hover:decoration-current"
        >
          {t("tierImprove")} <ChevronRight size={15} className="rtl:-scale-x-100" aria-hidden="true" />
        </Link>
      </div>
    </Land>
  );
}

/** The template's big chart card, for paid earnings per month. */
export function EarningsCard({ summary, className = "" }: Readonly<{ summary: Summary; className?: string }>) {
  const t = useTranslations("Home");
  return (
    <Land i={2} className={`cb-pane col-span-12 p-5 max-sm:p-4 ${className}`} label={t("earningsTitle")}>
      {summary ? (
        <EarningsChart earnings={summary.earnings} />
      ) : (
        <>
          <header className="mb-3.5 flex min-h-8 items-center">
            <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
              {t("earningsTitle")} <InfoDot text={t("earningsTip")} />
            </h2>
          </header>
          <p className="cb-muted cb-well grid h-59.5 place-items-center rounded-2xl p-4 text-center text-[13px] max-sm:h-40">
            {t("figuresNotConnected")}
          </p>
        </>
      )}
    </Land>
  );
}

/** The template's donut card ("Total visits"), for where the range's deals stand. */
export function DealMixCard({
  figures,
  range,
  className = "",
}: Readonly<{ figures: HomeFigures | null; range: HomeRange; className?: string }>) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const [focus, setFocus] = useState(-1);
  const stages = figures?.dealMix.stages ?? [];
  const counts = stages.map((s) => s.count);
  const total = counts.reduce((a, b) => a + b, 0);
  const share = stageShares(counts);
  const num = new Intl.NumberFormat(locale);
  const pct = new Intl.NumberFormat(locale, { style: "percent" });
  const segs = share.reduce<{ start: number; len: number }[]>((out, len) => {
    const prev = out.at(-1);
    return [...out, { start: prev ? prev.start + prev.len : 0, len: len * 100 }];
  }, []);
  const big = counts.reduce((b, c, j) => (c > (counts[b] ?? 0) ? j : b), 0);
  const k = focus < 0 ? big : focus;
  const shown = stages[k];
  return (
    <Land i={4} className={`cb-pane col-span-12 p-5 max-sm:p-4 ${className}`} label={t("dealMixTitle")}>
      <header className="mb-3.5 flex min-h-8 items-center">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          {t("dealMixTitle")} <InfoDot text={t("dealMixTip")} />
        </h2>
      </header>
      {figures === null ? (
        <p className="cb-muted cb-well rounded-2xl p-4 text-[13px]">{t("figuresNotConnected")}</p>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)_168px] items-center gap-4.5 max-sm:grid-cols-1">
          <div className="min-w-0">
            <p className="text-[26px] leading-[1.1] font-semibold tracking-tight">
              <Count key={range} value={total} format={whole} duration={1.3} delay={0.8} />
            </p>
            <p className="cb-faint mt-1.5 flex items-center gap-1.5 text-[12.5px]">
              {t(`compare_${range}`)} <Change value={relativeChange(total, figures.dealMix.previousTotal)} />
            </p>
            <ul className="m-0 mt-3.5 grid list-none gap-0.5 p-0">
              {stages.map((s, i) => (
                <li key={s.stage}>
                  <button
                    type="button"
                    aria-pressed={focus === i}
                    aria-label={t("dealMixItem", {
                      stage: t(`stage_${s.stage}`),
                      count: num.format(s.count),
                      share: pct.format(share[i] ?? 0),
                    })}
                    onPointerEnter={() => setFocus(i)}
                    onPointerLeave={() => setFocus(-1)}
                    onFocus={() => setFocus(i)}
                    onBlur={() => setFocus(-1)}
                    onClick={() => setFocus((f) => (f === i ? -1 : i))}
                    className={`-ms-2 flex w-full items-center gap-2.25 rounded-[9px] px-2 py-1.5 transition-[background-color,opacity] duration-200 hover:bg-(--cb-well) ${focus >= 0 && focus !== i ? "opacity-40" : ""}`}
                  >
                    <i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: `var(--cb-c${i + 1})` }} />
                    <span className="cb-muted flex-1 text-start text-[12.5px]">{t(`stage_${s.stage}`)}</span>
                    <b className="text-[12.5px] font-semibold">{num.format(s.count)}</b>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="relative aspect-square w-42 max-sm:row-start-1 max-sm:w-40 max-sm:justify-self-center">
            <svg viewBox="0 0 160 160" className="block h-full w-full overflow-visible" aria-hidden="true">
              <circle cx="80" cy="80" r="62" fill="none" stroke="var(--cb-well)" strokeWidth={20} />
              {segs.map((s, i) => (
                <motion.circle
                  key={stages[i]?.stage ?? `seg-${s.start}`}
                  cx="80"
                  cy="80"
                  r="62"
                  fill="none"
                  strokeWidth={20}
                  stroke={`var(--cb-c${i + 1})`}
                  onPointerEnter={() => setFocus(i)}
                  onPointerLeave={() => setFocus(-1)}
                  initial={{ pathLength: 0, rotate: -90 }}
                  animate={{
                    pathLength: Math.max(0, s.len - GAP) / 100,
                    rotate: -90 + (s.start + GAP / 2) * 3.6,
                    opacity: focus < 0 || focus === i ? 1 : 0.32,
                    scale: focus === i ? 1.06 : 1,
                  }}
                  transition={{
                    pathLength: { duration: 1.1, ease: IN_OUT, delay: 0.7 + i * 0.18 },
                    rotate: { duration: 1.1, ease: IN_OUT, delay: 0.7 + i * 0.18 },
                    default: { duration: 0.45, ease: EXPO },
                  }}
                  style={{ originX: "50%", originY: "50%" }}
                />
              ))}
            </svg>
            <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
              <b className="text-[26px] leading-[1.1] font-semibold tracking-[-0.03em]">
                <Count value={(share[k] ?? 0) * 100} format={(n) => pct.format(n / 100)} duration={0.6} />
              </b>
              <small className="cb-faint text-xs">{shown ? t(`stage_${shown.stage}`) : ""}</small>
            </div>
          </div>
        </div>
      )}
    </Land>
  );
}
