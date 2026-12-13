"use client";

import { useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { ChevronRight, Clock, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import type { MeResponse } from "@melp/contracts";
import type { HomeRange, HomeSummary, OnboardingResponse } from "@melp/contracts/draft";
import { homeStage } from "../../component/home/home-model";
import { DealMixCard, EarningsCard, FigureTiles, TierCard } from "../../component/home/partner-dashboard";
import { JoiningHome, JoiningWelcome } from "../../component/home/joining-home";
import { rememberWelcomed } from "../../component/home/welcome-cookie";
import { TeamCard, type HomeTeam } from "../../component/home/team-card";
import type { OnboardingState } from "../../component/onboarding/onboarding-source";
import { payoutReminder } from "../../component/onboarding/stages";
import { Link, useRouter } from "../../i18n/navigation";
import { RiseTitle } from "../corbel/components/rise-title";
import { Segmented } from "../corbel/components/segmented";
import { HREF, PAYOUT_DETAILS_HREF, type PageId, type PartnerRole } from "../shell/nav";
import { ACTION_CENTER_ID, ActionCenter, type ActionsState } from "./action-center/action-center";

export type HomeSection = "deals" | "earnings" | "brand" | "team";
type Approval = MeResponse["user"]["approvalStatus"];

/**
 * Partner Home, laid out like the Corbel template dashboard.
 *  - Joining (home-model.ts homeStage: not yet approved): a one-time welcome
 *    screen first (joining-home.tsx), then the setup card with the one next
 *    step, what opens after approval, and the Action Center.
 *  - Established: the dashboard. Key figures with mini charts, the Action
 *    Center beside tier progress, the latest deals, earnings beside the
 *    partnership card. Payout details put off or rejected (ADR 0013)
 *    are a header button with a dot, linking to Earnings.
 * Every value is the signed-in account's own: no example figures
 * (PRODUCT.md principle 3: empty is a starting line).
 */
export type HomeOverviewProps = Readonly<{
  name: string;
  org: string;
  role: PartnerRole;
  approval: Approval;
  sections: readonly HomeSection[];
  /** Every page this member can open; Action Center items link to them. */
  pages: readonly PageId[];
  actions: ActionsState;
  /** Onboarding progress, for roles that take part in it (nav.ts hasOnboarding); otherwise null. */
  onboarding: OnboardingState | null;
  /** GET /home's figures (draft contract home.ts); null while that source is not connected. */
  summary: HomeSummary | null;
  /** The team as the Team page reads it (team-source.ts), with the signed-in person for when there is no team source. */
  team: HomeTeam;
  /** The first-run welcome was already seen (its cookie, read on the server). */
  welcomed: boolean;
  onRetryActions?: () => void;
}>;

export function HomeOverview({
  name,
  org,
  role,
  approval,
  sections,
  pages,
  actions,
  onboarding,
  summary,
  team,
  welcomed,
  onRetryActions,
}: HomeOverviewProps) {
  const t = useTranslations("Home");
  const tOnboarding = useTranslations("Onboarding");
  const tRoles = useTranslations("Roles");
  const tDeals = useTranslations("Deals");

  const router = useRouter();
  // Production has no client-side reader: Try again reads Home again on the server.
  const retryActions = onRetryActions ?? (() => router.refresh());
  const [range, setRange] = useState<HomeRange>("30d");
  const record = onboardingRecord(onboarding);
  const stage = homeStage(approval, record);
  // Payout details put off ("Add later") or rejected: the one setup task left after the onboarding modal, sent on Earnings.
  const reminder = record === undefined ? null : payoutReminder(record);
  const established = stage === "established";
  const [seenWelcome, setSeenWelcome] = useState(welcomed);
  const joining = { name, org, role, approval, record, sections, pages, actions, onRetryActions: retryActions };

  if (!established && !seenWelcome) {
    const done = () => {
      rememberWelcomed();
      setSeenWelcome(true);
      // phones scroll the window; from lg the shell's <main> scrolls
      window.scrollTo({ top: 0 });
      document.getElementById("main")?.scrollTo({ top: 0 });
    };
    return <JoiningWelcome {...joining} onDone={done} />;
  }

  // While joining, the setup card carries the next step; the header button is an established partner's payout reminder.
  const continueSetup = established && reminder && (
    <Link href={PAYOUT_DETAILS_HREF} className="cb-btn cb-btn-ink relative max-sm:flex-1">
      {tOnboarding(`homePayout_${reminder}`)}
      <ChevronRight size={15} className="rtl:-scale-x-100" aria-hidden="true" />
      <SetupDot label={t("setupLeft")} />
    </Link>
  );
  const deals = sections.includes("deals");
  const register = deals && (
    <Link href={HREF.deals} className="cb-btn cb-btn-ink max-sm:flex-1">
      <Plus size={16} aria-hidden="true" />
      {tDeals("registerDeal")}
    </Link>
  );
  const ranges = HOME_RANGES.map((id) => ({ id, label: t(`range_${id}`) }));

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* the template's page head: title, then the status pill at the far end */}
      <div className="flex min-h-12 flex-wrap items-center gap-x-[clamp(20px,2.4vw,36px)] gap-y-3">
        <RiseTitle text={t("welcome", { name })} />
        <NeedsYouPill actions={actions} />
      </div>

      {/* the template's toolbar: tabs, a note on what the figures cover, then the page's one action (Settings lives in the person menu) */}
      <motion.div
        className="flex flex-wrap items-center justify-between gap-2.5"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.15 }}
      >
        {established ? (
          <>
            <div className="max-sm:flex-1 max-sm:[&>div]:w-full">
              <Segmented tabs label={t("rangeLabel")} items={ranges} value={range} onChange={setRange} />
            </div>
            <p className="cb-faint flex items-center gap-1.5 text-[12.5px] max-md:hidden">
              <Clock size={15} aria-hidden="true" />
              {t(`rangeNote_${range}`)}
            </p>
          </>
        ) : (
          <p className="cb-muted max-w-2xl min-w-0 flex-1 basis-80 text-[13.5px] text-pretty">
            {t("context", { org, role: tRoles(role) })} {t(approval)}
          </p>
        )}
        {(continueSetup || (established && register)) && (
          <div className="flex gap-2 max-sm:w-full">{continueSetup || register}</div>
        )}
      </motion.div>

      <Panel established={established} label={ranges.find((r) => r.id === range)?.label}>
        {established ? (
          <Dashboard
            role={role}
            sections={sections}
            pages={pages}
            actions={actions}
            summary={summary}
            team={team}
            range={range}
            onRetryActions={retryActions}
          />
        ) : (
          <JoiningHome {...joining} />
        )}
      </Panel>
    </div>
  );
}

const HOME_RANGES: readonly HomeRange[] = ["30d", "90d", "12m"];

/** The grid; on the dashboard it is the range tabs' panel, as in the template. */
function Panel({
  established,
  label,
  children,
}: Readonly<{ established: boolean; label?: string; children: ReactNode }>) {
  return (
    <div
      className="@container"
      role={established ? "tabpanel" : undefined}
      aria-label={established ? label : undefined}
    >
      <div className="grid grid-cols-12 gap-4 max-sm:gap-3">{children}</div>
    </div>
  );
}

/** The template's live pill, for what needs the reader: the Action Center's required items. */
function NeedsYouPill({ actions }: Readonly<{ actions: ActionsState }>) {
  const t = useTranslations("Home");
  if (actions.status !== "ready" || actions.data === null) return null;
  const count = actions.data.items.filter((a) => a.kind === "required").length;
  if (count === 0) return null;
  return (
    <a
      href={`#${ACTION_CENTER_ID}`}
      className="ms-auto inline-flex h-8.5 items-center gap-1.75 rounded-full bg-(--cb-mint) ps-3 pe-3.25 text-[13.5px] font-semibold text-[#14202a] [.cb[data-palette=mono]:not([data-theme=dark])_&]:shadow-[inset_0_0_0_1px_var(--cb-line)] [.cb[data-palette=mono][data-theme=dark]_&]:bg-(--cb-glass-2) [.cb[data-palette=mono][data-theme=dark]_&]:text-(--cb-text)"
    >
      <span className="cb-ping relative h-1.75 w-1.75 rounded-full bg-current" aria-hidden="true" />
      {t("pillNeedsYou", { count })}
    </a>
  );
}

/** The onboarding record for roles that onboard (null while not known); undefined for roles that don't. */
function onboardingRecord(onboarding: OnboardingState | null): OnboardingResponse | null | undefined {
  if (onboarding === null) return undefined;
  return onboarding.status === "ready" ? onboarding.data : null;
}

/** A dot on "Continue setup": setup is not finished, said in words too. */
function SetupDot({ label }: Readonly<{ label: string }>) {
  return (
    <span className="absolute -inset-e-0.5 -top-0.5 flex h-3 w-3">
      <span className="h-3 w-3 rounded-full bg-(--m-red-700) shadow-[0_0_0_2px_var(--m-bg)]" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/**
 * An established partner's Home, in the template dashboard's grid: the KPI
 * row; the dark gauge card (tier) beside the big chart (earnings); the wide
 * card (Action Center) beside a column of compact cards (deal mix, team),
 * each at its own height so none is stretched to the Action Center's. A
 * widget shows only for a role that opens its section; the rest widen to
 * fill the row.
 */
function Dashboard({
  role,
  sections,
  pages,
  actions,
  summary,
  team,
  range,
  onRetryActions,
}: Readonly<{
  role: PartnerRole;
  sections: readonly HomeSection[];
  pages: readonly PageId[];
  actions: ActionsState;
  summary: HomeSummary | null;
  team: HomeTeam;
  range: HomeRange;
  onRetryActions?: () => void;
}>) {
  const deals = sections.includes("deals");
  const earnings = sections.includes("earnings");
  const showTeam = sections.includes("team");
  const side = deals || showTeam;
  const figures = summary?.figures[range] ?? null;
  return (
    <>
      <FigureTiles figures={figures} range={range} deals={deals} earnings={earnings} />
      <TierCard summary={summary} className={earnings ? "@[1100px]:col-span-4" : ""} />
      {earnings && <EarningsCard summary={summary} className="@[1100px]:col-span-8" />}
      <ActionCenter
        i={3}
        state={actions}
        role={role}
        pages={pages}
        onRetry={onRetryActions}
        className={side ? "col-span-12 @[1100px]:col-span-7" : "col-span-12"}
      />
      {side && (
        <div className="col-span-12 flex flex-col gap-4 max-sm:gap-3 @[1100px]:col-span-5 @[1100px]:self-start">
          {deals && <DealMixCard figures={figures} range={range} />}
          {showTeam && <TeamCard team={team} />}
        </div>
      )}
    </>
  );
}
