import type { AnalyticsBentoProps } from "./types";

/* Placeholder figures for previewing the template. Replace with API data. */

const hourly = (peak: number, phase: number, scale: number) =>
  Array.from({ length: 24 }, (_, h) =>
    Math.round(scale * (0.25 + 0.75 * Math.max(0, Math.sin(((h - 6 + phase) / 24) * Math.PI * 2)) ** 1.4) * peak),
  );

export const analyticsSample: Pick<AnalyticsBentoProps, "revenue" | "sessions" | "categories" | "seasonality"> = {
  revenue: {
    label: "Revenue",
    value: 184_920,
    delta: "12.4%",
    note: "vs last 30 days",
    caption: "Last 12 weeks",
    series: [118, 124, 121, 133, 139, 136, 148, 152, 149, 163, 171, 185].map((v, i) => ({
      label: `Week ${i + 1}`,
      value: v * 1000,
    })),
  },
  sessions: {
    label: "Sessions",
    value: 48_210,
    delta: "8.1%",
    note: "Desktop vs mobile, by hour",
    desktop: [hourly(2600, 0, 1), hourly(2600, 0.6, 0.9), hourly(2600, -0.4, 0.8)],
    mobile: [hourly(3100, 2, 1), hourly(3100, 2.4, 0.88), hourly(3100, 1.6, 0.78)],
  },
  categories: {
    title: "Revenue by category",
    groups: [
      { id: "hw", name: "Hardware", color: "#3c2cff", ink: "light" },
      { id: "sw", name: "Software", color: "#22D3EE", ink: "dark" },
      { id: "sv", name: "Services", color: "#FFB800", ink: "dark" },
    ],
    periods: [
      { label: "This month", total: 184_920, delta: "12.4%", compare: "vs $164,520" },
      { label: "Last month", total: 164_520, delta: "6.2%", compare: "vs $154,910" },
      { label: "This quarter", total: 498_300, delta: "9.8%", compare: "vs $453,820" },
    ],
    items: [
      { name: "Laptops", group: "hw", values: [52_400, 47_100, 141_800] },
      { name: "Monitors", group: "hw", values: [18_300, 16_900, 49_200] },
      { name: "Accessories", group: "hw", values: [9_800, 9_100, 27_600] },
      { name: "Licences", group: "sw", values: [41_200, 36_400, 109_900] },
      { name: "Subscriptions", group: "sw", values: [27_900, 24_800, 76_300] },
      { name: "Onboarding", group: "sv", values: [21_700, 19_200, 58_100] },
      { name: "Support", group: "sv", values: [13_620, 11_020, 35_400] },
    ],
    table: {
      columns: ["Channel", "Orders", "Revenue"],
      rows: [
        { label: "Direct", values: ["1,204", "$96,410"] },
        { label: "Partners", values: ["842", "$61,880"] },
        { label: "Marketplace", values: ["391", "$26,630"] },
      ],
    },
  },
  seasonality: {
    title: "Seasonality",
    years: [
      {
        label: "2026",
        values: [92, 88, 104, 112, 121, 118, 109, 114, 131, 142, 168, 196].map((v) => v * 1000),
        stats: [
          { label: "Best month", value: 196_000, delta: "16.7%", note: "Dec" },
          { label: "Monthly average", value: 124_600, delta: "9.2%", note: "vs 2025" },
        ],
        rows: [
          { label: "Peak season", value: "Oct – Dec" },
          { label: "Quietest month", value: "Feb" },
        ],
      },
      {
        label: "2025",
        values: [84, 81, 93, 101, 108, 110, 99, 103, 119, 128, 151, 168].map((v) => v * 1000),
        stats: [
          { label: "Best month", value: 168_000, delta: "11.3%", note: "Dec" },
          { label: "Monthly average", value: 112_100, delta: "7.4%", note: "vs 2024" },
        ],
        rows: [
          { label: "Peak season", value: "Oct – Dec" },
          { label: "Quietest month", value: "Feb" },
        ],
      },
    ],
  },
};
