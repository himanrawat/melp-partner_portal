"use client";

import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { motion } from "motion/react";
import { CircleAlert, RotateCw, Unplug } from "lucide-react";
import { useTranslations } from "next-intl";
import type { OnboardingResponse } from "@melp/contracts/draft";
import { PartnerTrackSchema } from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { segmentTabId } from "../../components/corbel/components/segmented";
import { CALM } from "../../components/corbel/lib/motion";
import type { PartnerRole } from "../../components/shell/nav";
import { useDateFormat } from "../format/use-date-format";
import { AgreementPanel, ApplicationPanel, ApprovalPanel, TrainingPanel } from "./gate-panels";
import { onboardingApi, type OnboardingApi } from "./onboarding-api";
import { StageMark, StagePanel } from "./onboarding-parts";
import { STAGE_IDS, canAct, currentStage, stagesOf, type Stage, type StageId } from "./stages";
import { VerificationPanel } from "./verification-panel";

/**
 * What the onboarding page shows. `ready` with `data: null` means there is no
 * onboarding source yet (before backend phase B-2): the application can be
 * prepared, and every later gate says it is not connected, never "done".
 */
export type OnboardingState =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; data: OnboardingResponse | null }>
  | Readonly<{ status: "error"; lastRefreshedAt: string | null }>;

/** Before backend phase B-2 there is no onboarding source: the application can be prepared, later gates say "not connected". */
export const ONBOARDING_NOT_CONNECTED: OnboardingState = { status: "ready", data: null };

export type OnboardingViewProps = Readonly<{
  state: OnboardingState;
  role: PartnerRole;
  email: string;
  /** The step to open first, e.g. from a Home link; otherwise the current one. */
  initialStep?: StageId;
  onRetry?: () => void;
  /** Replaced in the development preview; production uses the API. */
  api?: OnboardingApi;
  openSigning?: (url: string) => void;
  /** Told after each successful change (development preview only). */
  onChange?: (data: OnboardingResponse) => void;
}>;

const goToProvider = (url: string) => window.location.assign(url);

export function OnboardingView(props: OnboardingViewProps) {
  const { state, onRetry } = props;
  if (state.status === "loading") return <Skeleton />;
  if (state.status === "error") return <Unavailable lastRefreshedAt={state.lastRefreshedAt} onRetry={onRetry} />;
  return <Gates {...props} initial={state.data} />;
}

const PANEL_ID = "onboarding-step";

function Gates({ initial, initialStep, role, email, api = onboardingApi, openSigning = goToProvider, onChange }: OnboardingViewProps & Readonly<{ initial: OnboardingResponse | null }>) {
  const [data, setData] = useState(initial);
  const latest = useRef(initial);
  const stages = stagesOf(data);
  const current = currentStage(stages);
  const [shown, setShown] = useState<StageId>(initialStep ?? current);
  const statusOf = (id: StageId) => stages.find((s) => s.id === id)?.status ?? "unknown";
  // Before B-2 every track is offered: the API will say which are open.
  const tracks = data?.tracks ?? PartnerTrackSchema.options;
  /**
   * Keeps the newest record: a slower response with an older snapshot (e.g. tax
   * and bank sent together) never undoes a later one. When the change moves
   * onboarding on, the next step is shown, so focus can follow it there.
   */
  const saved = (next: OnboardingResponse) => {
    if (latest.current !== null && Date.parse(next.refreshedAt) < Date.parse(latest.current.refreshedAt)) return;
    const before = currentStage(stagesOf(latest.current));
    const after = currentStage(stagesOf(next));
    latest.current = next;
    setData(next);
    if (after !== before) setShown(after);
    onChange?.(next);
  };
  /** The current gate's main button is the page's one red primary action. */
  const primary = (id: StageId) => id === current && canAct(role, id);

  const panel = (id: StageId) => {
    switch (id) {
      case "application":
        return <ApplicationPanel application={data?.application ?? null} tracks={tracks} email={email} canAct={canAct(role, id)} primary={primary(id)} api={api} onSaved={saved} />;
      case "approval":
        return <ApprovalPanel application={data?.application ?? null} />;
      case "agreement":
        return <AgreementPanel agreement={data?.agreement ?? null} canAct={canAct(role, id)} primary={primary(id)} api={api} openSigning={openSigning} />;
      case "verification":
        return (
          <div className="@container">
            <VerificationPanel tax={data?.tax ?? null} bank={data?.bank ?? null} canAct={canAct(role, id)} primary={primary(id)} api={api} onSaved={saved} />
          </div>
        );
      case "training":
        return <TrainingPanel training={data?.training ?? null} />;
    }
  };

  return (
    <div className="grid gap-4 max-sm:gap-3">
      <Overview stages={stages} current={current} shown={shown} onShow={setShown} refreshedAt={data?.refreshedAt ?? null} />
      <StagePanel key={shown} id={shown} panelId={PANEL_ID} status={statusOf(shown)}>
        {panel(shown)}
      </StagePanel>
    </div>
  );
}

const OVERVIEW_ID = "onboarding-overview";

/** Progress across the five gates and a step switcher; the chosen step's card sits below. */
function Overview({ stages, current, shown, onShow, refreshedAt }: Readonly<{
  stages: readonly Stage[];
  current: StageId;
  shown: StageId;
  onShow: (id: StageId) => void;
  refreshedAt: string | null;
}>) {
  const t = useTranslations("Onboarding");
  const fmt = useDateFormat();
  const done = stages.filter((s) => s.status === "done").length;
  return (
    <Land i={0} className="cb-pane grid gap-4.5 p-4 sm:px-5.5 sm:py-5" aria-labelledby={OVERVIEW_ID}>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h2 id={OVERVIEW_ID} className="text-[17px] font-semibold tracking-[-0.01em]">{t("trackerTitle")}</h2>
          <p className="cb-faint mt-0.5 max-w-2xl text-[13px]">{t("overviewSub")}</p>
        </div>
        <ProgressBar done={done} total={stages.length} />
      </header>
      <StageTabs stages={stages} current={current} shown={shown} onShow={onShow} />
      {refreshedAt === null ? (
        <p className="cb-muted flex items-start gap-2 border-t border-(--cb-line) pt-3.5 text-[12.5px] leading-relaxed">
          <Unplug size={15} strokeWidth={1.6} aria-hidden="true" className="mt-0.5 flex-none" />
          {t("notConnected")}
        </p>
      ) : (
        <p className="cb-faint border-t border-(--cb-line) pt-3.5 text-[12px]">
          <time dateTime={refreshedAt}>{t("refreshed", { time: fmt.moment(refreshedAt) })}</time>
        </p>
      )}
    </Land>
  );
}

function ProgressBar({ done, total }: Readonly<{ done: number; total: number }>) {
  const t = useTranslations("Onboarding");
  const label = t("trackerProgress", { done, total });
  return (
    <div className="grid w-full gap-1.5 sm:w-56">
      <span className="cb-muted text-end text-[12.5px] font-semibold max-sm:text-start">{label}</span>
      <div className="cb-well h-2 overflow-hidden rounded-full" role="img" aria-label={label}>
        <motion.span
          className="block h-full origin-left rounded-full bg-(--cb-pill) rtl:origin-right"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: done / total }}
          transition={{ duration: 0.8, ease: CALM }}
        />
      </div>
    </div>
  );
}

/**
 * The five gates as tabs (WAI-ARIA tabs pattern: one tab stop, arrow keys move
 * and select). Each shows its order, name and status in words, never colour alone.
 */
function StageTabs({ stages, current, shown, onShow }: Readonly<{ stages: readonly Stage[]; current: StageId; shown: StageId; onShow: (id: StageId) => void }>) {
  const t = useTranslations("Onboarding");
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const at = stages.findIndex((s) => s.id === shown);
    // In right-to-left text the next step is to the left.
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const forward = (e.key === "ArrowRight") !== rtl;
    let n = (at + (forward ? 1 : stages.length - 1)) % stages.length;
    if (e.key === "Home") n = 0;
    if (e.key === "End") n = stages.length - 1;
    const next = stages.at(n);
    if (!next) return;
    onShow(next.id);
    e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]")[n]?.focus();
  };
  return (
    <div className="m-noscroll -mx-1 overflow-x-auto px-1 py-0.5">
      <div role="tablist" aria-label={t("trackerTitle")} onKeyDown={onKey} className="grid min-w-[44rem] grid-cols-5 gap-1.5">
        {stages.map((s, n) => {
          const on = s.id === shown;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              id={segmentTabId(PANEL_ID, s.id)}
              aria-controls={PANEL_ID}
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              onClick={() => onShow(s.id)}
              className={`grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1 rounded-2xl p-2.5 text-start transition-colors ${on ? "bg-(--cb-glass-3) shadow-[0_2px_8px_rgba(20,40,56,.08),inset_0_0_0_1px_var(--cb-line)]" : "hover:bg-(--cb-surface-2)"}`}
            >
              <StageMark status={s.status} n={n + 1} />
              <span className="grid min-w-0">
                <span className="truncate text-[13px] font-semibold">{t(`stage_${s.id}`)}</span>
                <span className="cb-faint truncate text-[11.5px]">
                  {t(`status_${s.status}`)}
                  {s.id === current ? <span className="sr-only">{`, ${t("currentStep")}`}</span> : null}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Skeleton() {
  const t = useTranslations("Onboarding");
  return (
    <div role="status" aria-label={t("loading")} className="grid gap-4 max-sm:gap-3">
      <div className="cb-pane grid gap-4 p-5" aria-hidden="true">
        <div className="cb-well h-5 w-40 animate-pulse rounded-full" />
        <div className="grid grid-cols-5 gap-1.5">
          {STAGE_IDS.map((k) => <div key={k} className="cb-well h-12 animate-pulse rounded-2xl" />)}
        </div>
      </div>
      <div className="cb-pane cb-hatch h-72 rounded-[22px]" aria-hidden="true" />
    </div>
  );
}

function Unavailable({ lastRefreshedAt, onRetry }: Readonly<{ lastRefreshedAt: string | null; onRetry?: () => void }>) {
  const t = useTranslations("Onboarding");
  const tCommon = useTranslations("Common");
  const fmt = useDateFormat();
  return (
    <Land immediate className="cb-pane flex max-w-3xl flex-wrap items-start gap-3 p-6">
      <span className="cb-well grid h-10 w-10 flex-none place-items-center rounded-xl text-(--m-red-700)"><CircleAlert size={19} strokeWidth={1.6} aria-hidden="true" /></span>
      <div role="status" className="min-w-0 flex-1">
        <h2 className="text-[15px] font-semibold">{t("errorTitle")}</h2>
        <p className="cb-muted mt-0.5 text-[13px] leading-relaxed">{t("errorBody")}</p>
        <p className="cb-faint mt-1.5 text-[12px]">
          {lastRefreshedAt === null
            ? t("neverRefreshed")
            : <time dateTime={lastRefreshedAt}>{t("lastRefresh", { time: fmt.moment(lastRefreshedAt) })}</time>}
        </p>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="m-btn self-center">
          <RotateCw size={14} aria-hidden="true" />{tCommon("retry")}
        </button>
      )}
    </Land>
  );
}
