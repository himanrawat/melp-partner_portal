/* ── the numbers behind the dashboard ───────────────────────────────────── */
export type Scope = "all" | "online" | "store";
export const SCOPES: { id: Scope; label: string }[] = [
  { id: "all", label: "Overview" },
  { id: "online", label: "Online" },
  { id: "store", label: "In store" },
];
export const YEAR = 2026;
export const MONTH = 9;
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const REV: Record<"online" | "store", Record<"cur" | "prev", number[]>> = {
  online: {
    cur: [11.2, 13.4, 16.8, 14.1, 18.9, 25.4, 21.7, 19.6, 23.8, 26.1, 27.5, 31.2],
    prev: [8.4, 9.9, 12.1, 11.6, 14.2, 18.8, 16.4, 15.1, 17.9, 18.6, 21.3, 26.8],
  },
  store: {
    cur: [7.6, 8.1, 9.4, 9.9, 10.2, 13.1, 12.6, 11.8, 12.9, 13.4, 14.8, 18.6],
    prev: [6.9, 7.2, 8.8, 8.1, 9.6, 11.4, 10.9, 10.3, 11.2, 11.9, 13.6, 17.4],
  },
};
export function revenue(scope: Scope, year: "cur" | "prev"): number[] {
  if (scope !== "all") return REV[scope][year].slice();
  return REV.online[year].map((v, i) => +(v + (REV.store[year][i] ?? 0)).toFixed(1));
}
export function axisMax(s: Scope) {
  const top = Math.max(...revenue(s, "cur"), ...revenue(s, "prev")) * 1.04;
  const step = [5, 10, 15, 20, 25, 30].find((st) => st * 4 >= top) ?? 30;
  return step * 4;
}
export const AOV: Record<Scope, number> = { all: 71, online: 64, store: 86 };
export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DAYPARTS = ["12 AM – 8 AM", "8 AM – 12 PM", "12 PM – 4 PM", "4 PM – 12 AM"];
export const DAYPART_SHORT = ["12–8a", "8a–12p", "12–4p", "4p–12a"];
export const HEAT: Record<"online" | "store", number[][]> = {
  online: [
    [1800, 1650, 1720, 1900, 2100, 2600, 2400],
    [5200, 4800, 5600, 5100, 4700, 6900, 7400],
    [6100, 5900, 6400, 7200, 6600, 8800, 9100],
    [8900, 8200, 9600, 9100, 7700, 6400, 8300],
  ],
  store: [
    [0, 0, 0, 0, 0, 0, 0],
    [620, 540, 600, 680, 820, 1900, 1500],
    [980, 910, 1040, 1150, 1380, 2600, 2200],
    [740, 690, 810, 880, 1240, 1500, 900],
  ],
};
export const heat = (s: Scope) =>
  s !== "all" ? HEAT[s] : HEAT.online.map((r, i) => r.map((v, j) => v + (HEAT.store[i]?.[j] ?? 0)));
export interface Split {
  label: string;
  value: number;
}
export function visitSplit(s: Scope): { total: number; delta: number; label: string; parts: Split[] } {
  if (s === "store")
    return {
      total: 52460,
      delta: 0.031,
      label: "Store footfall",
      parts: [
        { label: "Walk-in", value: 37250 },
        { label: "Click & collect", value: 11020 },
        { label: "Appointments", value: 4190 },
      ],
    };
  if (s === "online")
    return {
      total: 162400,
      delta: 0.112,
      label: "Website visits",
      parts: [
        { label: "Mobile", value: 103940 },
        { label: "Desktop", value: 47100 },
        { label: "Tablet", value: 11360 },
      ],
    };
  return {
    total: 214860,
    delta: 0.085,
    label: "Total visits",
    parts: [
      { label: "Website", value: 162400 },
      { label: "In store", value: 41440 },
      { label: "Click & collect", value: 11020 },
    ],
  };
}
export const KPI: Record<
  Scope,
  {
    active: number;
    activeD: number;
    units: number;
    unitsD: number;
    conv: number;
    convD: number;
    score: number;
    scoreD: number;
    note: [string, string];
  }
> = {
  all: {
    active: 48320,
    activeD: 0.142,
    units: 3842,
    unitsD: 0.064,
    conv: 0.048,
    convD: -0.002,
    score: 86,
    scoreD: 3,
    note: ["Ahead of plan", "Both channels beat last month. Online did most of the lifting."],
  },
  online: {
    active: 31140,
    activeD: 0.186,
    units: 2316,
    unitsD: 0.098,
    conv: 0.039,
    convD: -0.004,
    score: 91,
    scoreD: 6,
    note: ["Online is carrying the quarter", "Mobile checkout is converting better since the new payment page."],
  },
  store: {
    active: 17180,
    activeD: 0.071,
    units: 1526,
    unitsD: 0.022,
    conv: 0.074,
    convD: 0.008,
    score: 74,
    scoreD: -2,
    note: ["Shops slightly behind plan", "Weekday footfall dipped at Harbor. Weekends are still strong."],
  },
};
export const UNIT_TARGET: Record<Scope, number> = { all: 5000, online: 3000, store: 2000 };
export const EQ: Record<Scope, number[]> = {
  all: [0.42, 0.55, 0.5, 0.68, 0.61, 0.74, 0.58, 0.82, 0.7, 0.9],
  online: [0.35, 0.48, 0.44, 0.6, 0.56, 0.66, 0.5, 0.7, 0.62, 0.78],
  store: [0.6, 0.72, 0.66, 0.8, 0.7, 0.88, 0.76, 0.9, 0.84, 1],
};
export const fillY = (v: number, max: number) => (1 - Math.min(1, v / max)) * 100;
