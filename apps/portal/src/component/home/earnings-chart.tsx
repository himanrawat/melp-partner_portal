"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import type { EarningsSummary, Money } from "@melp/contracts/draft";
import { Count } from "../../components/corbel/components/count";
import { InfoDot } from "../../components/corbel/components/info-dot";
import { Segmented } from "../../components/corbel/components/segmented";
import { fillY } from "../../components/corbel/data/dashboard";
import { useSize } from "../../components/corbel/lib/hooks";
import { BACK, EXPO } from "../../components/corbel/lib/motion";
import { formatMoney, formatMoneyCompact } from "../format/money";
import { chartSize, moneyFromUnits, niceMax, relativeChange } from "./home-model";

const MONTH_COUNT = 12;
/** The template's plot height, used until the plot has been measured. */
const DEFAULT_PLOT_HEIGHT = 238;
/** The tooltip's height and gap above the lens cap, in pixels (the template's). */
const TIP_HEIGHT = 96;
const TIP_GAP = 14;
const AXIS_LINES = 5;

function monthForKey(key: string, index: number): number | undefined {
  switch (key) {
    case "ArrowRight":
      return index + 1;
    case "ArrowLeft":
      return index - 1;
    case "Home":
      return 0;
    case "End":
      return MONTH_COUNT - 1;
    default:
      return undefined;
  }
}

type Year = EarningsSummary["years"][number];

/** The last month with a payout figure, or January when the year has none yet. */
function lastEnded(year: Year): number {
  let last = 0;
  year.months.forEach((m, i) => {
    if (m !== null) last = i;
  });
  return last;
}

function useLabels() {
  const locale = useLocale();
  return {
    month: (year: number, m: number) =>
      new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(year, m, 1))),
    monthYear: (year: number, m: number) =>
      new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: "UTC" }).format(
        new Date(Date.UTC(year, m, 1)),
      ),
    year: (year: number) =>
      new Intl.DateTimeFormat(locale, { year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, 0, 1))),
    compact: (money: Money) => formatMoneyCompact(locale, money),
    exact: (money: Money) => formatMoney(locale, money),
    percent: (n: number) =>
      new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1, signDisplay: "always" }).format(n),
  };
}

/** Paid per month as the template's revenue chart: hatched bars, a gliding lens with its tooltip, the average line, this year or last. */
export function EarningsChart({ earnings }: Readonly<{ earnings: EarningsSummary }>) {
  const t = useTranslations("Home");
  const label = useLabels();
  const years = earnings.years;
  const [yearIndex, setYearIndex] = useState(years.length - 1);
  const year = years[yearIndex] ?? years[years.length - 1];
  const [pinned, setPinned] = useState(() => (year ? lastEnded(year) : 0));
  const [shown, setShown] = useState(pinned);
  const [capKey, setCapKey] = useState(0);
  const [entered, setEntered] = useState(false);
  const [plotRef, plot] = useSize<HTMLDivElement>();
  const btns = useRef<(HTMLButtonElement | null)[]>([]);
  const reduce = useReducedMotion();
  useEffect(() => {
    const timer = window.setTimeout(() => setEntered(true), reduce ? 0 : 1500);
    return () => window.clearTimeout(timer);
  }, [reduce]);
  if (!year) return null;

  const currency = year.paid.currency;
  const values = (y: Year) => y.months.map((m) => (m === null ? 0 : chartSize(m)));
  const data = values(year);
  const max = niceMax(Math.max(...years.flatMap(values)));
  const ended = data.filter((_, i) => year.months[i] !== null);
  const avg = ended.length === 0 ? 0 : ended.reduce((a, b) => a + b, 0) / ended.length;
  const v = data[shown] ?? 0;
  const paid = year.months[shown] ?? null;
  const before = years[yearIndex - 1]?.months[shown] ?? null;
  const change = paid && before ? relativeChange(chartSize(paid), chartSize(before)) : null;
  const H = plot.h || DEFAULT_PLOT_HEIGHT;
  const tipY = Math.max(-10, (H * fillY(v, max)) / 100 - TIP_HEIGHT - TIP_GAP);
  const yearItems = years.map((y, i) => ({ id: String(i), label: label.year(y.year) }));
  const glide = entered ? { duration: 0.55, ease: EXPO } : { duration: 0.7, ease: EXPO, delay: 1.5 };

  const selectMonth = (index: number) => {
    setPinned(index);
    setShown(index);
  };
  const selectYear = (id: string) => {
    const next = Number(id);
    const y = years[next];
    setYearIndex(next);
    if (y) selectMonth(lastEnded(y));
  };
  const onKey = (i: number) => (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const next = monthForKey(e.key, i);
    if (next === undefined || next < 0 || next >= MONTH_COUNT) return;
    e.preventDefault();
    selectMonth(next);
    btns.current[next]?.focus();
  };
  const amountOf = (m: Money | null) => (m === null ? t("chartNotYet") : label.compact(m));
  let changeClass = "";
  if (change !== null) changeClass = change < 0 ? "is-down" : "is-up";

  return (
    <>
      <header className="mb-3.5 flex min-h-8 flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          {t("earningsTitle")} <InfoDot text={t("earningsTip")} />
        </h2>
        <span className="cb-faint text-[12.5px] max-sm:order-3 max-sm:w-full">
          {t("earningsPaidIn", { amount: label.exact(year.paid), year: label.year(year.year) })}
        </span>
        {years.length > 1 && (
          <div className="ms-auto">
            <Segmented small label={t("chartYear")} items={yearItems} value={String(yearIndex)} onChange={selectYear} />
          </div>
        )}
      </header>
      <div className="relative pb-7">
        <div ref={plotRef} className="relative h-59.5 max-sm:h-52.5">
          <div className="absolute inset-0 flex flex-col justify-between" aria-hidden="true">
            {Array.from({ length: AXIS_LINES }, (_, i) => (
              <div key={`axis-${i}`} className="relative h-0 ps-11 max-sm:ps-9.5">
                <motion.i
                  className="block origin-left border-t border-dashed border-(--cb-line-2) rtl:origin-right"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 1.1, ease: EXPO, delay: 0.55 + i * 0.06 }}
                />
                <span className="cb-faint absolute start-0 -top-2 w-9 text-end text-[11px] max-sm:w-8">
                  <Count
                    value={max * (1 - i / (AXIS_LINES - 1))}
                    format={(n) => label.compact(moneyFromUnits(n, currency))}
                    duration={0.9}
                  />
                </span>
              </div>
            ))}
          </div>
          {avg > 0 && (
            <motion.div
              className="pointer-events-none absolute start-11 inset-e-0 top-0 z-2 h-0 border-t-[1.5px] border-dashed border-(--cb-c4) max-sm:start-9.5"
              initial={{ opacity: 0, y: H }}
              animate={{ opacity: 1, y: H * (1 - avg / max) }}
              transition={{ duration: 1, ease: EXPO, delay: entered ? 0.15 : 1.3 }}
              aria-hidden="true"
            >
              <span className="absolute inset-e-0 -top-5.25 rounded-md bg-(--cb-sea-soft) px-1.75 py-px text-[11px] font-semibold text-(--cb-sea)">
                {t("chartAverage", { amount: label.compact(moneyFromUnits(avg, currency)) })}
              </span>
            </motion.div>
          )}
          <fieldset className="absolute inset-y-0 start-11 inset-e-0 min-w-0 max-sm:start-9.5">
            <legend className="sr-only">{t("chartLegend", { year: label.year(year.year) })}</legend>
            <div className="absolute inset-0 grid grid-cols-12" dir="ltr">
              <motion.div
                className="pointer-events-none absolute inset-y-0 left-0 z-1 flex justify-center"
                style={{ width: "calc(100% / 12)" }}
                initial={{ x: "0%", opacity: 0 }}
                animate={{ x: `${shown * 100}%`, opacity: paid === null ? 0 : 1 }}
                transition={{ x: glide, opacity: { duration: 0.3, delay: entered ? 0 : 1.4 } }}
                aria-hidden="true"
              >
                <span className="relative h-full w-[min(30px,66%)] overflow-hidden rounded-full">
                  <motion.span
                    className="cb-lens absolute inset-0 rounded-full"
                    initial={{ y: "100%" }}
                    animate={{ y: `${fillY(v, max)}%` }}
                    transition={entered ? { duration: 0.6, ease: EXPO } : { duration: 0.8, ease: EXPO, delay: 1.5 }}
                  >
                    <motion.span
                      key={capKey}
                      className="absolute top-1.75 left-1/2 -ml-1.25 h-2.5 w-2.5 rounded-full bg-white shadow-[0_0_0_4px_rgba(255,255,255,.3)]"
                      initial={{ scale: capKey ? 1.8 : 1 }}
                      animate={{ scale: 1 }}
                      transition={{ duration: 0.6, ease: BACK }}
                    />
                  </motion.span>
                </span>
              </motion.div>
              {year.months.map((m, i) => (
                <button
                  key={`${year.year}-${label.month(year.year, i)}`}
                  ref={(el) => {
                    btns.current[i] = el;
                  }}
                  type="button"
                  tabIndex={i === pinned ? 0 : -1}
                  aria-label={`${label.monthYear(year.year, i)}: ${amountOf(m)}`}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") setShown(i);
                  }}
                  onPointerLeave={(event) => {
                    if (event.pointerType === "mouse") setShown(pinned);
                  }}
                  onClick={() => {
                    selectMonth(i);
                    setCapKey((key) => key + 1);
                  }}
                  onFocus={() => setShown(i)}
                  onBlur={() => setShown(pinned)}
                  onKeyDown={onKey(i)}
                  className="group relative flex h-full justify-center rounded-[10px] focus-visible:-outline-offset-2"
                >
                  <span className="relative h-full w-[min(30px,66%)] overflow-hidden rounded-full">
                    <motion.span
                      className={`absolute inset-0 rounded-full ${m === null ? "cb-hatch-fc" : "cb-hatch"}`}
                      initial={{ y: "100%" }}
                      animate={{ y: `${m === null ? 100 : fillY(data[i] ?? 0, max)}%` }}
                      transition={{
                        duration: entered ? 0.77 : 1.1,
                        ease: EXPO,
                        delay: (entered ? 0.05 : 0.55) + i * (entered ? 0.03 : 0.045),
                      }}
                    />
                  </span>
                  <motion.span
                    className={`absolute -bottom-6.25 text-[11px] transition-colors ${i === shown ? "font-semibold" : "cb-faint"}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.5 + i * 0.03 }}
                  >
                    {label.month(year.year, i)}
                  </motion.span>
                </button>
              ))}
              <motion.div
                className="pointer-events-none absolute top-0 left-0 z-3"
                style={{ width: "calc(100% / 12)" }}
                initial={{ x: "0%", y: tipY, opacity: 0, scale: 0.9 }}
                animate={{ x: `${shown * 100}%`, y: tipY, opacity: paid === null ? 0 : 1, scale: 1 }}
                transition={{
                  x: glide,
                  y: glide,
                  opacity: { duration: 0.4, delay: entered ? 0 : 1.95 },
                  scale: { duration: 0.5, ease: BACK, delay: entered ? 0 : 1.95 },
                }}
                aria-hidden="true"
              >
                <motion.div
                  className="cb-tip absolute top-0 left-1/2 min-w-41 rounded-xl px-3 py-2.5 text-xs"
                  initial={false}
                  animate={{ x: `-${10 + (shown / 11) * 80}%` }}
                  transition={glide}
                >
                  <p className="mb-1.75 font-semibold">{label.monthYear(year.year, shown)}</p>
                  <dl className="m-0 grid gap-1">
                    <div className="flex justify-between gap-4.5">
                      <dt className="opacity-70">{t("chartPaid")}</dt>
                      <dd className="m-0 font-semibold">{paid ? label.compact(paid) : "—"}</dd>
                    </div>
                    <div className="flex justify-between gap-4.5">
                      <dt className="opacity-70">{t("chartVsLastYear")}</dt>
                      <dd className={`m-0 font-semibold ${changeClass}`}>
                        {change === null ? "—" : label.percent(change)}
                      </dd>
                    </div>
                  </dl>
                </motion.div>
              </motion.div>
            </div>
          </fieldset>
        </div>
        <p className="sr-only" aria-live="polite">
          {label.monthYear(year.year, shown)}: {amountOf(paid)}
        </p>
      </div>
    </>
  );
}
