"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Count } from "../components/count";
import { InfoDot } from "../components/info-dot";
import { Segmented } from "../components/segmented";
import { AOV, MONTH, MONTHS, Scope, YEAR, axisMax, fillY, revenue } from "../data/dashboard";
import { money, moneyK, num } from "../lib/format";
import { useSize } from "../lib/hooks";
import { BACK, EXPO } from "../lib/motion";

type RevenueYear = "cur" | "prev";
const MONTH_COUNT = MONTHS.length;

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

function chartStats({ scope, year, shown }: { scope: Scope; year: RevenueYear; shown: number }) {
  const data = revenue(scope, year);
  const previousRevenue = revenue(scope, "prev")[shown];
  const max = axisMax(scope);
  const isFc = (i: number) => year === "cur" && i > MONTH;
  const done = data.filter((_, i) => !isFc(i));
  const sum = done.reduce((a, b) => a + b, 0);
  const avg = sum / done.length;
  const total = sum * 1000;
  const yr = year === "cur" ? YEAR : YEAR - 1;
  const v = data[shown] ?? 0;
  const yoy = year === "cur" && previousRevenue ? (v - previousRevenue) / previousRevenue : null;
  const isDown = yoy !== null && yoy < 0;
  const trendClass = isDown ? "is-down" : "is-up";
  const yoyClass = yoy === null ? "" : trendClass;
  const yoySign = isDown ? "−" : "+";
  const yoyLabel = yoy === null ? "—" : `${yoySign}${Math.abs(yoy * 100).toFixed(1)}%`;
  return { data, max, isFc, avg, total, yr, v, yoyClass, yoyLabel };
}

export function RevenueChart({ scope }: Readonly<{ scope: Scope }>) {
  const [year, setYear] = useState<RevenueYear>("cur");
  const [pinned, setPinned] = useState(MONTH);
  const [shown, setShown] = useState(MONTH);
  const [capKey, setCapKey] = useState(0);
  const [entered, setEntered] = useState(false);
  const [plotRef, plot] = useSize<HTMLDivElement>();
  const btns = useRef<(HTMLButtonElement | null)[]>([]);
  const reduce = useReducedMotion();
  useEffect(() => {
    const timer = window.setTimeout(() => setEntered(true), reduce ? 0 : 1500);
    return () => window.clearTimeout(timer);
  }, [reduce]);
  const { data, max, isFc, avg, total, yr, v, yoyClass, yoyLabel } = chartStats({ scope, year, shown });
  const H = plot.h || 238;
  const barTop = (H * fillY(v, max)) / 100;
  const tipY = Math.max(-10, barTop - 96 - 14);
  const selectMonth = (index: number) => {
    setPinned(index);
    setShown(index);
  };
  const onKey = (i: number) => (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const next = monthForKey(e.key, i);
    if (next === undefined || next < 0 || next >= MONTH_COUNT) return;
    e.preventDefault();
    selectMonth(next);
    btns.current[next]?.focus();
  };
  const glide = entered ? { duration: 0.55, ease: EXPO } : { duration: 0.7, ease: EXPO, delay: 1.5 };
  return (
    <>
      <header className="mb-3.5 flex min-h-8 flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          Revenue <InfoDot text={`Monthly revenue. November and December ${YEAR} are the forecast.`} />
        </h2>
        <span className="cb-faint text-[12.5px] max-sm:order-3 max-sm:w-full">
          {money(total)} {year === "cur" ? "so far this year" : `in ${YEAR - 1}`}
        </span>
        <div className="ml-auto">
          <Segmented<RevenueYear>
            small
            label="Year"
            items={[
              { id: "prev", label: String(YEAR - 1) },
              { id: "cur", label: String(YEAR) },
            ]}
            value={year}
            onChange={setYear}
          />
        </div>
      </header>
      <div className="relative pb-7">
        <div ref={plotRef} className="relative h-59.5 max-sm:h-52.5">
          {/* y axis: five dashed lines, labels count to the new scale */}
          <div className="absolute inset-0 flex flex-col justify-between" aria-hidden="true">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="relative h-0 pl-11 max-sm:pl-9.5">
                <motion.i
                  className="block origin-left border-t border-dashed border-(--cb-line-2)"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 1.1, ease: EXPO, delay: 0.55 + i * 0.06 }}
                />
                <span className="cb-faint absolute -top-2 left-0 w-9 text-right text-[11px] max-sm:w-8">
                  <Count
                    value={max * (1 - i / 4)}
                    format={(n) => (n < 0.5 ? "$0" : `$${Math.round(n)}k`)}
                    duration={0.9}
                  />
                </span>
              </div>
            ))}
          </div>
          {/* the dashed average line */}
          <motion.div
            className="pointer-events-none absolute top-0 right-0 left-11 z-2 h-0 border-t-[1.5px] border-dashed border-(--cb-c4) max-sm:left-9.5"
            initial={{ opacity: 0, y: H }}
            animate={{ opacity: 1, y: H * (1 - avg / max) }}
            transition={{ duration: 1, ease: EXPO, delay: entered ? 0.15 : 1.3 }}
            aria-hidden="true"
          >
            <span className="absolute -top-5.25 right-0 rounded-md bg-(--cb-sea-soft) px-1.75 py-px text-[11px] font-semibold text-(--cb-sea)">
              avg {moneyK(avg * 1000)}
            </span>
          </motion.div>
          <fieldset className="absolute inset-y-0 right-0 left-11 min-w-0 max-sm:left-9.5">
            <legend className="sr-only">Monthly revenue, {yr}. Use the arrow keys to read each month.</legend>
            <div className="absolute inset-0 grid grid-cols-12">
              {/* the lens: one highlighted bar that glides between months */}
              <motion.div
                className="pointer-events-none absolute inset-y-0 left-0 z-1 flex justify-center"
                style={{ width: "calc(100% / 12)" }}
                initial={{ x: "0%", opacity: 0 }}
                animate={{ x: `${shown * 100}%`, opacity: 1 }}
                transition={{ x: glide, opacity: { duration: 0.3, delay: entered ? 0 : 1.4 } }}
                aria-hidden="true"
              >
                <span className="relative h-full w-[min(30px,66%)] overflow-hidden rounded-full">
                  <motion.span
                    className={`cb-lens absolute inset-0 rounded-full ${isFc(shown) ? "is-fc" : ""}`}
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
              {MONTHS.map((m, i) => (
                <button
                  key={m}
                  ref={(el) => {
                    btns.current[i] = el;
                  }}
                  type="button"
                  tabIndex={i === pinned ? 0 : -1}
                  aria-label={`${m} ${yr}: ${moneyK((data[i] ?? 0) * 1000)}${isFc(i) ? " forecast" : ""}`}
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
                      className={`absolute inset-0 rounded-full ${isFc(i) ? "cb-hatch-fc" : "cb-hatch"}`}
                      initial={{ y: "100%" }}
                      animate={{ y: `${fillY(data[i] ?? 0, max)}%` }}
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
                    {m}
                  </motion.span>
                </button>
              ))}
              {/* the tooltip rides with the lens */}
              <motion.div
                className="pointer-events-none absolute top-0 left-0 z-3"
                style={{ width: "calc(100% / 12)" }}
                initial={{ x: "0%", y: tipY, opacity: 0, scale: 0.9 }}
                animate={{ x: `${shown * 100}%`, y: tipY, opacity: 1, scale: 1 }}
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
                  <p className="mb-1.75 flex items-center justify-between gap-2 font-semibold">
                    <span>
                      {MONTHS[shown]} {yr}
                    </span>
                    {isFc(shown) && (
                      <em className="rounded-[5px] bg-[rgba(142,195,234,.25)] px-1.5 py-px text-[11px] not-italic">
                        Forecast
                      </em>
                    )}
                  </p>
                  <dl className="m-0 grid gap-1">
                    <div className="flex justify-between gap-4.5">
                      <dt className="opacity-70">Revenue</dt>
                      <dd className="m-0 font-semibold">
                        <Count value={v * 1000} format={money} duration={0.6} />
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4.5">
                      <dt className="opacity-70">Orders</dt>
                      <dd className="m-0 font-semibold">
                        <Count value={(v * 1000) / AOV[scope]} format={num} duration={0.6} />
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4.5">
                      <dt className="opacity-70">vs last year</dt>
                      <dd className={`m-0 font-semibold ${yoyClass}`}>{yoyLabel}</dd>
                    </div>
                  </dl>
                </motion.div>
              </motion.div>
            </div>
          </fieldset>
        </div>
        <p className="sr-only" aria-live="polite">
          {MONTHS[shown]} {yr}: {money(v * 1000)} revenue{isFc(shown) ? " (forecast)" : ""}.
        </p>
      </div>
    </>
  );
}
