"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, Clock, Download, ShoppingCart } from "lucide-react";
import { InfoDot } from "../components/info-dot";
import { Land } from "../components/land";
import { Segmented } from "../components/segmented";
import { Donut } from "./donut";
import { Gauge } from "./gauge";
import { Heatmap } from "./heatmap";
import { Equaliser, MiniBars, MiniRing, Spark } from "./kpi-charts";
import { KpiTile } from "./kpi-tile";
import { RevenueChart } from "./revenue-chart";
import { EQ, KPI, MONTH, MONTHS, SCOPES, Scope, UNIT_TARGET, YEAR, revenue } from "../data/dashboard";
import { View } from "../data/navigation";
import { money, num, pct } from "../lib/format";
import { BACK } from "../lib/motion";

export function DashboardView({
  storeName,
  onGo,
  toast,
}: Readonly<{ storeName: string; onGo: (v: View) => void; toast: (t: string) => void }>) {
  const [scope, setScope] = useState<Scope>("all");
  const [exported, setExported] = useState(false);
  const k = KPI[scope];
  const r = revenue(scope, "cur");
  const rev = (r[MONTH] ?? 0) * 1000,
    prevRev = (r[MONTH - 1] ?? 1) * 1000;
  const last3 = [r[MONTH - 2] ?? 0, r[MONTH - 1] ?? 0, r[MONTH] ?? 0];
  const doExport = () => {
    const label = { all: "overview", online: "online", store: "in-store" }[scope];
    const rows: (string | number)[][] = [
      [storeName, `Dashboard export (${label})`],
      [],
      ["Key figure", "Value"],
      ["Active sales", k.active],
      ["Revenue", rev],
      ["Units sold", k.units],
      ["Conversion rate", pct(k.conv, 1)],
      ["Sales score", k.score],
      [],
      ["Month", `Revenue ${YEAR} (USD)`],
      ...MONTHS.map((m, i) => [m + (i > MONTH ? " (forecast)" : ""), Math.round((r[i] ?? 0) * 1000)]),
    ];
    const csv = rows
      .map((row) =>
        row.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replaceAll('"', '""')}"` : String(c))).join(","),
      )
      .join("\n");
    try {
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `corbel-${label}-${YEAR}.csv`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      /* a sandboxed preview may block downloads: the toast still confirms */
    }
    setExported(true);
    window.setTimeout(() => setExported(false), 1600);
    toast(`Exported corbel-${label}-${YEAR}.csv`);
  };
  return (
    <div className="flex flex-col gap-4">
      <motion.div
        className="flex flex-wrap items-center justify-between gap-2.5"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.15 }}
      >
        <div className="max-sm:flex-1 max-sm:[&>div]:w-full">
          <Segmented tabs label="Sales channel" items={SCOPES} value={scope} onChange={setScope} />
        </div>
        <p className="cb-faint flex items-center gap-1.5 text-[12.5px] max-md:hidden">
          <Clock size={15} aria-hidden="true" />
          October {YEAR}, month to date
        </p>
        <div className="flex gap-2 max-sm:w-full">
          <button type="button" className="cb-btn max-sm:flex-1" onClick={() => onGo("orders")}>
            <ShoppingCart size={16} aria-hidden="true" />
            Open orders
          </button>
          <button type="button" className="cb-btn cb-btn-ink max-sm:flex-1" onClick={doExport}>
            <motion.span
              key={String(exported)}
              initial={{ scale: 0.72 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.55, ease: BACK }}
              className="inline-flex"
            >
              {exported ? <Check size={16} aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
            </motion.span>
            Export
          </button>
        </div>
      </motion.div>

      <div className="@container" role="tabpanel" aria-label={SCOPES.find((s) => s.id === scope)?.label}>
        <div className="grid grid-cols-12 gap-4 max-sm:gap-3">
          <section
            aria-label="Key figures"
            className="col-span-12 grid grid-cols-2 gap-4 max-sm:gap-2.5 @[760px]:grid-cols-4"
          >
            <KpiTile
              i={0}
              tone="sky"
              label="Active sales"
              tip="Value of orders placed but not yet delivered."
              value={k.active}
              format={money}
              delta={k.activeD}
              more="See orders"
              onMore={() => onGo("orders")}
            >
              <MiniBars values={last3} delay={0.45} />
            </KpiTile>
            <KpiTile
              i={1}
              tone="mint"
              label="Revenue"
              tip="Revenue this month across the channels shown."
              value={rev}
              format={money}
              delta={(rev - prevRev) / prevRev}
              more="See orders"
              onMore={() => onGo("orders")}
            >
              <Spark scope={scope} delay={0.45} />
            </KpiTile>
            <KpiTile
              i={2}
              tone="lemon"
              label="Units sold"
              tip="Items sold this month against the monthly target."
              value={k.units}
              format={num}
              delta={k.unitsD}
              more="See workspace"
              onMore={() => onGo("workspace")}
            >
              <MiniRing share={Math.min(1, k.units / UNIT_TARGET[scope])} delay={0.45} />
            </KpiTile>
            <KpiTile
              i={3}
              tone="coral"
              label="Conversion rate"
              tip="Share of visits that end in an order."
              value={k.conv}
              format={(n) => pct(n, 1)}
              delta={k.convD}
              points
              more="See orders"
              onMore={() => onGo("orders")}
            >
              <Equaliser values={EQ[scope]} delay={0.45} />
            </KpiTile>
          </section>

          <Land
            i={1}
            className="cb-ocean col-span-12 flex flex-col p-5 max-sm:p-4 @[700px]:grid @[700px]:grid-cols-2 @[700px]:items-center @[700px]:gap-x-6 @[1100px]:col-span-4 @[1100px]:flex"
            label="Sales performance"
          >
            <header className="mb-3.5 flex min-h-8 items-center @[700px]:col-span-2">
              <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
                Sales performance{" "}
                <InfoDot text="A score out of 100 from revenue, orders and conversion against plan." />
              </h2>
            </header>
            <Gauge score={k.score} scoreD={k.scoreD} />
            <div className="flex flex-col @[1100px]:contents">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={k.note[0]}
                  className="mt-4 grid gap-1"
                  aria-live="polite"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6, transition: { duration: 0.2 } }}
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                >
                  <h3 className="text-sm font-semibold">{k.note[0]}</h3>
                  <p className="cb-muted text-[12.5px]">{k.note[1]}</p>
                </motion.div>
              </AnimatePresence>
              <button
                type="button"
                onClick={() => onGo("workspace")}
                className="mt-auto inline-flex items-center gap-1.5 self-start pt-3.5 text-[12.5px] font-semibold underline decoration-(--cb-line-2) underline-offset-[3px] hover:decoration-current"
              >
                Improve your score <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </Land>

          <Land i={2} className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-8" label="Revenue">
            <RevenueChart scope={scope} />
          </Land>

          <Land i={3} className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-7" label="Visits by time">
            <Heatmap scope={scope} />
          </Land>

          <Land i={4} className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-5" label="Visits">
            <Donut scope={scope} />
          </Land>
        </div>
      </div>
    </div>
  );
}
