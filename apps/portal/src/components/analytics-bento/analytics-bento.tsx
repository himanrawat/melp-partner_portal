"use client";

/*
 * Analytics Bento (21st.dev, romanvasnev/analytics-bento), split into parts.
 * Four live cards: revenue, sessions, categories and seasonality. SVG only,
 * no chart library. Surfaces and text come from the theme tokens in
 * ../theme.css; chart colours are props.
 */

import { useEffect, useState } from "react";
import { CategoriesCard, RevenueCard, SeasonalityCard, SessionsCard } from "./components/cards";
import { CreditBadge } from "../shared/credit-badge";
import { TooltipProvider } from "./components/tooltip";
import type { AnalyticsBentoProps, ColorPair } from "./types";

const ENTER_DELAY = ["", "delay-75", "delay-150", "delay-200"];

export function AnalyticsBento({
  currency = "$",
  revenue,
  sessions,
  categories,
  seasonality,
  colors = {},
  fontFamily = "Geist, ui-sans-serif, system-ui, -apple-system, sans-serif",
  monoFamily = "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  credit = true,
  className = "",
  style,
  ...rest
}: AnalyticsBentoProps) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(r);
  }, []);

  const c = {
    revenue: colors.revenue ?? (["var(--ab-rev-a)", "var(--ab-rev-b)"] as ColorPair),
    desktop: colors.desktop ?? (["#22D3EE", "#3c2cff"] as ColorPair),
    mobile: colors.mobile ?? (["#FFB800", "#FF3DA5"] as ColorPair),
    radar: colors.radar ?? "var(--ab-radar)",
  };
  const enter = (i: number) =>
    `transition-[opacity,transform] duration-1000 [transition-timing-function:cubic-bezier(.2,.9,.25,1)] motion-reduce:transition-none ${shown ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3.5"} ${ENTER_DELAY[i]}`;
  const shared = { currency, mono: monoFamily };

  return (
    <div className={`ab-root w-full text-foreground ${className}`} style={{ fontFamily, ...style }} {...rest}>
      <TooltipProvider mono={monoFamily}>
        <div className="grid grid-cols-12 gap-4">
          <RevenueCard
            {...shared}
            revenue={revenue}
            colors={c.revenue}
            className={`col-span-12 lg:col-span-5 ${enter(0)}`}
          />
          <SessionsCard
            mono={monoFamily}
            sessions={sessions}
            colors={{ desktop: c.desktop, mobile: c.mobile }}
            className={`col-span-12 lg:col-span-7 ${enter(1)}`}
          />
          <CategoriesCard {...shared} categories={categories} className={`col-span-12 lg:col-span-7 ${enter(2)}`} />
          <SeasonalityCard
            {...shared}
            seasonality={seasonality}
            color={c.radar}
            className={`col-span-12 lg:col-span-5 ${enter(3)}`}
          />
        </div>
      </TooltipProvider>

      {credit && (
        <div className="mt-5 flex justify-end">
          <CreditBadge />
        </div>
      )}
      <style>{`
.ab-root{--ab-radar:#12b863;--ab-rev-a:#12b863;--ab-rev-b:#12b863}
.dark .ab-root{--ab-radar:#3BF08C;--ab-rev-a:#22D3EE;--ab-rev-b:#3BF08C}
`}</style>
    </div>
  );
}
