import type { ComponentProps, ReactNode } from "react";

export type Point = { label: string; value: number };

export interface RevenueData {
  label: string;
  value: number;
  delta: string;
  note?: ReactNode;
  caption?: string;
  series: Point[];
}

export interface SessionsData {
  label: string;
  value: number;
  delta: string;
  note?: ReactNode;
  /** Values per hour; the first array is the current period, the rest are prior periods. */
  desktop: number[][];
  mobile: number[][];
  labels?: Partial<SessionLabels>;
}

export interface SessionLabels {
  desktop: string;
  mobile: string;
  prior: string;
  current: string;
}

export interface CategoryGroup {
  id: string;
  name: string;
  color: string;
  ink?: "dark" | "light";
}

export interface CategoriesData {
  title: string;
  groups: CategoryGroup[];
  periods: { label: string; total: number; delta: string; compare: string }[];
  /** One value per period, in the same order as `periods`. */
  items: { name: string; group: string; values: number[] }[];
  table?: { columns: string[]; rows: { label: string; values: string[] }[] };
}

export interface SeasonalityYear {
  label: string;
  values: number[];
  stats: { label: string; value: number; delta: string; note: string }[];
  rows: { label: string; value: string }[];
}

export interface SeasonalityData {
  title: string;
  axis?: string[];
  years: SeasonalityYear[];
}

export type ColorPair = [string, string];

/** Chart colours. Each can be any CSS colour. */
export interface AnalyticsColors {
  revenue?: ColorPair;
  desktop?: ColorPair;
  mobile?: ColorPair;
  radar?: string;
}

export type AnalyticsBentoProps = ComponentProps<"div"> & {
  currency?: string;
  revenue: RevenueData;
  sessions: SessionsData;
  categories: CategoriesData;
  seasonality: SeasonalityData;
  colors?: AnalyticsColors;
  fontFamily?: string;
  monoFamily?: string;
  /** The "by vasnev.art" badge under the grid. */
  credit?: boolean;
};
