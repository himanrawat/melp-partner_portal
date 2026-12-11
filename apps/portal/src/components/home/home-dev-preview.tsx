"use client";

import NextLink from "next/link";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, FlaskConical } from "lucide-react";
import { Segmented } from "../corbel/components/segmented";
import type { ActionsState } from "./action-center/action-center";
import { DEV_FIXTURE_MARKER, sampleActions } from "./fixtures/actions";
import { HomeOverview, type HomeOverviewProps } from "./home-overview";

type Mode = "real" | "sample" | "loading" | "error";
const MODES: { id: Mode; label: string }[] = [
  { id: "real", label: "Real" },
  { id: "sample", label: "Sample" },
  { id: "loading", label: "Loading" },
  { id: "error", label: "Error" },
];

/**
 * Development only (the Home page never renders this in a production build;
 * CI checks the build for DEV_FIXTURE_MARKER): a floating switch between the
 * real Home, the Action Center with fictional sample actions (typed by the
 * draft GET /actions schema), and its loading and failure states. The
 * populated Phase 1 layout plan stays on its own dev route, so its placeholder
 * figures never enter Home's module graph. English only, like the other dev
 * previews.
 */
export function HomeDevPreview(props: HomeOverviewProps) {
  const [mode, setMode] = useState<Mode>("real");
  const sample = useMemo(() => sampleActions(new Date()), []);

  const actions: Readonly<Record<Mode, ActionsState>> = {
    real: props.actions,
    sample: { status: "ready", data: sample },
    loading: { status: "loading" },
    error: { status: "error", lastRefreshedAt: sample.refreshedAt },
  };

  const retry = mode === "error" ? () => setMode("loading") : undefined;

  return (
    <div data-dev-fixture={mode === "real" ? undefined : DEV_FIXTURE_MARKER}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={mode} exit={{ opacity: 0, y: -8, transition: { duration: 0.2 } }}>
          <HomeOverview {...props} actions={actions[mode]} onRetryActions={retry} />
        </motion.div>
      </AnimatePresence>

      <aside
        aria-label="Development preview"
        className="fixed bottom-23 inset-e-4 z-80 flex items-center gap-2 rounded-full bg-(--m-float) py-1.5 pe-1.5 ps-3 shadow-[var(--m-shadow-pop),inset_0_0_0_1px_var(--m-line)] lg:bottom-5 lg:inset-e-5"
      >
        <FlaskConical size={15} strokeWidth={1.6} className="m-faint" aria-hidden="true" />
        <span className="m-faint text-[11px] font-bold uppercase tracking-[0.12em]">Dev</span>
        <Segmented small label="Home preview" items={MODES} value={mode} onChange={setMode} />
        <NextLink href="/templates/partner-home" className="m-faint inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-[12px] font-semibold hover:text-(--m-ink)">
          Plan<ArrowUpRight size={13} className="rtl:-scale-x-100" aria-hidden="true" />
        </NextLink>
      </aside>
    </div>
  );
}
