"use client";

import { useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Segmented } from "../corbel/components/segmented";
import { Toasts, useToasts } from "../corbel/shell/toasts";
import { STYLE } from "../corbel/styles";
import { EmptyState } from "./empty-state";
import { PlanShell } from "./shell";
import { WithData } from "./with-data";

type Mode = "data" | "empty";
const MODES: { id: Mode; label: string }[] = [
  { id: "data", label: "With data" },
  { id: "empty", label: "New partner (empty)" },
];

/** Partner Home UI plan: Corbel pieces, placeholder data, two states. */
export function PartnerHomePlan() {
  const [mode, setMode] = useState<Mode>("data");
  const [dark, setDark] = useState(false);
  const [toasts, toast] = useToasts();
  return (
    <MotionConfig reducedMotion="user">
      <div
        data-theme={dark ? "dark" : "light"}
        data-palette="mono"
        className="cb relative isolate min-h-dvh w-full min-w-0 overflow-x-clip"
      >
        <style>{STYLE}</style>
        <div className="cb-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>

        {/* plan controls: not part of the product UI */}
        <div className="sticky top-0 z-50 flex flex-wrap items-center justify-center gap-3 border-b border-(--cb-line) bg-(--cb-glass-2) px-4 py-2 backdrop-blur">
          <span className="cb-faint text-[12px] font-semibold tracking-[0.12em] uppercase">UI plan · sample data</span>
          <Segmented small label="Preview state" items={MODES} value={mode} onChange={setMode} />
        </div>

        <div className="relative mx-auto w-full max-w-[100rem]">
          <PlanShell dark={dark} onTheme={() => setDark((d) => !d)}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={mode} exit={{ opacity: 0, y: -8, transition: { duration: 0.2 } }}>
                {mode === "data" ? <WithData toast={toast} /> : <EmptyState toast={toast} />}
              </motion.div>
            </AnimatePresence>
          </PlanShell>
        </div>
        <Toasts toasts={toasts} />
      </div>
    </MotionConfig>
  );
}
