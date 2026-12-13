"use client";

import { useState, type ReactNode } from "react";
import type { CategoriesData, ColorPair, RevenueData, SeasonalityData, SessionLabels, SessionsData } from "../types";
import { Card, CountUp, Delta, LegendSwatch, monoStyle, Segmented } from "./primitives";
import { Radar } from "./radar";
import { RevenueChart } from "./revenue-chart";
import { SessionsChart } from "./sessions-chart";
import { Treemap } from "./treemap";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DEFAULT_SESSION_LABELS: SessionLabels = {
  desktop: "Desktop",
  mobile: "Mobile",
  prior: "Prior weeks",
  current: "this week",
};

type Shared = { currency: string; mono: string; className?: string };

/** Headline figure with a delta, used at the top of the revenue and sessions cards. */
function Headline({
  label,
  value,
  prefix,
  delta,
  note,
  mono,
}: Readonly<{ label: string; value: number; prefix?: string; delta: string; note?: ReactNode; mono: string }>) {
  return (
    <>
      <div className="text-[13px] tracking-[-0.01em] text-muted-foreground">{label}</div>
      <div className="mt-2.5 text-[38px] leading-none font-medium sm:text-[44px]" style={monoStyle(mono)}>
        <CountUp value={value} prefix={prefix} />
        <Delta className="ml-2.5 align-[6px] text-sm">{delta}</Delta>
      </div>
      {note && <div className="mt-2 text-[13px] tracking-[-0.01em] text-muted-foreground/80">{note}</div>}
    </>
  );
}

export function RevenueCard({
  revenue,
  colors,
  currency,
  mono,
  className = "",
}: Shared & { revenue: RevenueData; colors: ColorPair }) {
  return (
    <Card className={`flex flex-col ${className}`} aria-label={revenue.label}>
      <div className="flex flex-1 flex-col gap-5 sm:flex-row">
        <div className="shrink-0">
          <Headline
            label={revenue.label}
            value={revenue.value}
            prefix={currency}
            delta={revenue.delta}
            note={revenue.note}
            mono={mono}
          />
        </div>
        <RevenueChart series={revenue.series} caption={revenue.caption} prefix={currency} colors={colors} mono={mono} />
      </div>
    </Card>
  );
}

export function SessionsCard({
  sessions,
  colors,
  mono,
  className = "",
}: Omit<Shared, "currency"> & { sessions: SessionsData; colors: { desktop: ColorPair; mobile: ColorPair } }) {
  const labels = { ...DEFAULT_SESSION_LABELS, ...sessions.labels };
  const hasPrior = sessions.desktop.length > 1 || sessions.mobile.length > 1;
  return (
    <Card className={`flex flex-col ${className}`} aria-label={sessions.label}>
      <div className="flex flex-1 flex-col gap-5 sm:flex-row">
        <div className="shrink-0">
          <Headline
            label={sessions.label}
            value={sessions.value}
            delta={sessions.delta}
            note={sessions.note}
            mono={mono}
          />
          <div className="mt-3.5 flex flex-wrap gap-x-3.5 gap-y-1.5 text-xs tracking-[-0.01em] text-muted-foreground">
            <LegendSwatch background={`linear-gradient(90deg,${colors.desktop[0]},${colors.desktop[1]})`}>
              {labels.desktop}
            </LegendSwatch>
            <LegendSwatch background={`linear-gradient(90deg,${colors.mobile[0]},${colors.mobile[1]})`}>
              {labels.mobile}
            </LegendSwatch>
            {hasPrior && (
              <LegendSwatch background="color-mix(in oklch, var(--muted-foreground) 50%, transparent)">
                {labels.prior}
              </LegendSwatch>
            )}
          </div>
        </div>
        <SessionsChart desktop={sessions.desktop} mobile={sessions.mobile} labels={labels} colors={colors} />
      </div>
    </Card>
  );
}

export function CategoriesCard({
  categories,
  currency,
  mono,
  className = "",
}: Shared & { categories: CategoriesData }) {
  const [period, setPeriod] = useState(0);
  return (
    <Card className={className} aria-label={categories.title}>
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <h2 className="m-0 text-[17px] font-semibold tracking-[-0.02em]">{categories.title}</h2>
        <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-xs tracking-[-0.01em] text-muted-foreground">
          {categories.groups.map((g) => (
            <span key={g.id} className="inline-flex items-center gap-1.5">
              <i className="size-2 rounded-xs" style={{ background: g.color }} />
              {g.name}
            </span>
          ))}
        </div>
      </div>
      <div className="my-4.5 grid grid-cols-3 gap-1.5 sm:gap-3">
        {categories.periods.map((p, i) => (
          <button
            key={p.label}
            type="button"
            aria-pressed={i === period}
            onClick={() => setPeriod(i)}
            className="-m-2.5 rounded-[14px] p-2.5 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex items-center gap-1.5 text-[13px] font-semibold tracking-[-0.01em]">
              <i
                className={`size-1.5 rounded-full transition-colors ${i === period ? "bg-emerald-500 dark:bg-emerald-400" : "bg-muted-foreground/60"}`}
              />
              {p.label}
            </div>
            <div className="mt-1.5 text-xl leading-none font-medium sm:text-[28px]" style={monoStyle(mono)}>
              <CountUp value={p.total} prefix={currency} />
              <Delta className="ml-1.5 hidden align-[4px] text-xs sm:inline-flex">{p.delta}</Delta>
            </div>
            <div className="mt-1.5 hidden text-xs tracking-[-0.01em] text-muted-foreground/80 sm:block">
              {p.compare}
            </div>
          </button>
        ))}
      </div>
      <Treemap data={categories} period={period} mono={mono} />
      {categories.table && (
        <table className="mt-4.5 w-full border-collapse text-sm">
          <thead>
            <tr>
              {categories.table.columns.map((h, i) => (
                <th
                  key={h}
                  className={`pb-2 text-xs font-medium tracking-[-0.01em] text-muted-foreground ${i ? "text-right" : "text-left"}`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {categories.table.rows.map((r) => (
              <tr key={r.label} className="border-t border-border">
                <td className="py-2.75 text-left tracking-[-0.01em] text-muted-foreground">{r.label}</td>
                {r.values.map((v, i) => (
                  <td
                    key={categories.table?.columns[i + 1] ?? v}
                    className="py-2.75 text-right"
                    style={monoStyle(mono)}
                  >
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

export function SeasonalityCard({
  seasonality,
  color,
  currency,
  mono,
  className = "",
}: Shared & { seasonality: SeasonalityData; color: string }) {
  const [year, setYear] = useState(0);
  const Y = seasonality.years[year];
  if (!Y) return null;
  return (
    <Card className={className} aria-label={seasonality.title}>
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <h2 className="m-0 text-[17px] font-semibold tracking-[-0.02em]">{seasonality.title}</h2>
        <Segmented label="Year" items={seasonality.years.map((y) => y.label)} value={year} onChange={setYear} />
      </div>
      <Radar
        values={Y.values}
        axis={seasonality.axis ?? MONTHS}
        year={Y.label}
        color={color}
        prefix={currency}
        mono={mono}
      />
      <div className="mt-2 grid grid-cols-2 gap-3">
        {Y.stats.map((s) => (
          <div key={s.label}>
            <div className="text-[13px] tracking-[-0.01em] text-muted-foreground">{s.label}</div>
            <div className="mt-1.5 text-[26px] leading-none font-medium sm:text-[30px]" style={monoStyle(mono)}>
              <CountUp value={s.value} prefix={currency} />
            </div>
            <div className="mt-1.5 text-xs text-muted-foreground/80">
              <Delta className="mr-1.5">{s.delta}</Delta>
              <span style={monoStyle(mono)}>{s.note}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3.5">
        {Y.rows.map((r) => (
          <div key={r.label} className="flex justify-between border-t border-border py-2.75 text-sm">
            <span className="tracking-[-0.01em] text-muted-foreground">{r.label}</span>
            <span style={monoStyle(mono)}>{r.value}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
