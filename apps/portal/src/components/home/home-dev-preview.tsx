"use client";

import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { FlaskConical } from "lucide-react";
import { Segmented } from "../corbel/components/segmented";
import { WithData } from "../partner-home-plan/with-data";
import { useToast } from "../shell/toasts";

type Mode = "real" | "sample";
const MODES: { id: Mode; label: string }[] = [
  { id: "real", label: "Real" },
  { id: "sample", label: "Sample data" },
];

/**
 * Development only (the Home page never renders this in a production build):
 * a floating switch between the real Home and the populated Phase 1 layout
 * with placeholder figures. English only, like the other dev previews.
 */
export function HomeDevPreview({ children }: Readonly<{ children: ReactNode }>) {
  const [mode, setMode] = useState<Mode>("real");
  const toast = useToast();
  return (
    <>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={mode} exit={{ opacity: 0, y: -8, transition: { duration: 0.2 } }}>
          {mode === "real" ? children : <div className="pb-8 pt-2"><WithData toast={(text) => toast(text)} /></div>}
        </motion.div>
      </AnimatePresence>

      <aside
        aria-label="Development preview"
        className="fixed bottom-[92px] end-4 z-[80] flex items-center gap-2 rounded-full bg-[var(--m-float)] py-1.5 pe-1.5 ps-3 shadow-[var(--m-shadow-pop),inset_0_0_0_1px_var(--m-line)] lg:bottom-5 lg:end-5"
      >
        <FlaskConical size={15} strokeWidth={1.6} className="m-faint" aria-hidden="true" />
        <span className="m-faint text-[11px] font-bold uppercase tracking-[0.12em]">Dev</span>
        <Segmented small label="Home preview" items={MODES} value={mode} onChange={setMode} />
      </aside>
    </>
  );
}
