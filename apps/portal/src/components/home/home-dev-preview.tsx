"use client";

import NextLink from "next/link";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, FlaskConical } from "lucide-react";
import { sampleHome } from "../../component/home/fixtures/home";
import { sampleTeam } from "../../component/team/fixtures/team";
import { sampleOnboarding, type SampleId } from "../../component/onboarding/fixtures/onboarding";
import { Segmented } from "../corbel/components/segmented";
import { DEV_FIXTURE_MARKER, sampleActions } from "./fixtures/actions";
import { HomeOverview, type HomeOverviewProps } from "./home-overview";

type Mode = "real" | "joined" | "review" | "setupLeft" | "established" | "loading" | "error";
const MODES: { id: Mode; label: string }[] = [
  { id: "real", label: "Real" },
  { id: "joined", label: "Just joined" },
  { id: "review", label: "Account review" },
  { id: "setupLeft", label: "Setup left" },
  { id: "established", label: "All filled in" },
  { id: "loading", label: "Loading" },
  { id: "error", label: "Error" },
];

/** What a mode changes on Home; anything left out comes from the real account. */
type Overrides = Partial<
  Pick<HomeOverviewProps, "approval" | "actions" | "onboarding" | "summary" | "team" | "welcomed">
>;

/**
 * Development only (the Home page never renders this in a production build;
 * CI checks the build for DEV_FIXTURE_MARKER): a floating switch between the
 * real Home and two fictional partners, typed by the draft schemas:
 *  - Just joined: account waiting for review, onboarding not started, an
 *    Action Center that is connected but has nothing yet.
 *  - Account review: the same, for a role without onboarding (sales,
 *    member): only the account and Melp's review are on the path.
 *  - Setup left: approved and working (the dashboard with sample figures),
 *    payout details put off ("Add later"), so the payout reminder carries a dot.
 *  - All filled in: approved, every onboarding gate done, a full Action
 *    Center and the dashboard with sample figures.
 * Loading and Error show the Action Center's own states. Roles without
 * onboarding keep none in every mode. Sample figures come from
 * component/home/fixtures, typed by the draft GET /home contract. English
 * only, like the other dev previews.
 */
export function HomeDevPreview(props: HomeOverviewProps) {
  const [mode, setMode] = useState<Mode>("real");
  const overrides = useMemo((): Readonly<Record<Mode, Overrides>> => {
    const now = new Date();
    const actions = sampleActions(now);
    const summary = sampleHome(now);
    const team = {
      state: { status: "ready" as const, data: sampleTeam("team", props.team.me, now) },
      me: props.team.me,
    };
    const withOnboarding = (id: SampleId) =>
      props.onboarding === null ? null : { status: "ready" as const, data: sampleOnboarding(id, now) };
    return {
      real: {},
      joined: {
        approval: "pending",
        onboarding: withOnboarding("new"),
        actions: { status: "ready", data: { refreshedAt: actions.refreshedAt, items: [] } },
        summary: null,
        team: { state: { status: "ready", data: null }, me: props.team.me },
        // A partner who just joined sees the first-run welcome every time this mode is picked.
        welcomed: false,
      },
      review: {
        approval: "pending",
        onboarding: null,
        actions: { status: "ready", data: { refreshedAt: actions.refreshedAt, items: [] } },
        summary: null,
        team: { state: { status: "ready", data: null }, me: props.team.me },
        welcomed: false,
      },
      setupLeft: {
        approval: "approved",
        onboarding: withOnboarding("deferred"),
        actions: { status: "ready", data: actions },
        summary,
        team,
      },
      established: {
        approval: "approved",
        onboarding: withOnboarding("done"),
        // Onboarding is finished, so no onboarding action is left.
        actions: {
          status: "ready",
          data: { ...actions, items: actions.items.filter((a) => a.module !== "onboarding") },
        },
        summary,
        team,
      },
      loading: { actions: { status: "loading" }, team: { state: { status: "loading" }, me: props.team.me } },
      error: {
        actions: { status: "error", lastRefreshedAt: actions.refreshedAt },
        team: { state: { status: "error", lastRefreshedAt: null }, me: props.team.me },
      },
    };
  }, [props.onboarding, props.team.me]);

  const retry = mode === "error" ? () => setMode("loading") : undefined;

  return (
    <div data-dev-fixture={mode === "real" ? undefined : DEV_FIXTURE_MARKER}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={mode} exit={{ opacity: 0, y: -8, transition: { duration: 0.2 } }}>
          <HomeOverview {...props} {...overrides[mode]} onRetryActions={retry} />
        </motion.div>
      </AnimatePresence>

      <aside
        aria-label="Development preview"
        className="fixed inset-e-4 bottom-23 z-80 flex items-center gap-2 rounded-full bg-(--m-float) py-1.5 ps-3 pe-1.5 shadow-[var(--m-shadow-pop),inset_0_0_0_1px_var(--m-line)] lg:inset-e-5 lg:bottom-5"
      >
        <FlaskConical size={15} strokeWidth={1.6} className="m-faint" aria-hidden="true" />
        <span className="m-faint text-[11px] font-bold tracking-[0.12em] uppercase">Dev</span>
        <Segmented small label="Home preview" items={MODES} value={mode} onChange={setMode} />
        <NextLink
          href="/templates/partner-home"
          className="m-faint inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-[12px] font-semibold hover:text-(--m-ink)"
        >
          Plan
          <ChevronRight size={15} className="rtl:-scale-x-100" aria-hidden="true" />
        </NextLink>
      </aside>
    </div>
  );
}
