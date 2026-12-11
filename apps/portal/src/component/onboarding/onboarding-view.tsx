"use client";

import { useRef, useState } from "react";
import { CircleAlert, RotateCw, Unplug } from "lucide-react";
import { useTranslations } from "next-intl";
import type { OnboardingResponse } from "@melp/contracts/draft";
import { PartnerTrackSchema } from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import type { PartnerRole } from "../../components/shell/nav";
import { useDateFormat } from "../format/use-date-format";
import { AgreementPanel, ApplicationPanel, ApprovalPanel, TrainingPanel } from "./gate-panels";
import { onboardingApi, type OnboardingApi } from "./onboarding-api";
import { StageMark, StagePanel, StatusBadge, stageAnchor } from "./onboarding-parts";
import { canAct, currentStage, stagesOf, type Stage, type StageId } from "./stages";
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

export type OnboardingViewProps = Readonly<{
  state: OnboardingState;
  role: PartnerRole;
  email: string;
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

function Gates({ initial, role, email, api = onboardingApi, openSigning = goToProvider, onChange }: OnboardingViewProps & Readonly<{ initial: OnboardingResponse | null }>) {
  const [data, setData] = useState(initial);
  const latest = useRef(initial);
  const stages = stagesOf(data);
  const current = currentStage(stages);
  const statusOf = (id: StageId) => stages.find((s) => s.id === id)?.status ?? "unknown";
  // Before B-2 every track is offered: the API will say which are open.
  const tracks = data?.tracks ?? PartnerTrackSchema.options;
  /** Keeps the newest record: a slower response with an older snapshot (e.g. tax and bank sent together) never undoes a later one. */
  const saved = (next: OnboardingResponse) => {
    if (latest.current !== null && Date.parse(next.refreshedAt) < Date.parse(latest.current.refreshedAt)) return;
    latest.current = next;
    setData(next);
    onChange?.(next);
  };
  /** The current gate's main button is the page's one red primary action. */
  const primary = (id: StageId) => id === current && canAct(role, id);

  return (
    <div className="@container">
      <div className="grid grid-cols-12 items-start gap-4 max-sm:gap-3">
        <Tracker stages={stages} current={current} refreshedAt={data?.refreshedAt ?? null} />
        <div className="col-span-12 grid gap-4 max-sm:gap-3 @[1100px]:col-span-8">
          <StagePanel id="application" i={1} status={statusOf("application")}>
            <ApplicationPanel application={data?.application ?? null} tracks={tracks} email={email} canAct={canAct(role, "application")} primary={primary("application")} api={api} onSaved={saved} />
          </StagePanel>
          <StagePanel id="approval" i={2} status={statusOf("approval")}>
            <ApprovalPanel application={data?.application ?? null} />
          </StagePanel>
          <StagePanel id="agreement" i={3} status={statusOf("agreement")}>
            <AgreementPanel agreement={data?.agreement ?? null} canAct={canAct(role, "agreement")} primary={primary("agreement")} api={api} openSigning={openSigning} />
          </StagePanel>
          <StagePanel id="verification" i={4} status={statusOf("verification")}>
            <div className="@container">
              <VerificationPanel tax={data?.tax ?? null} bank={data?.bank ?? null} canAct={canAct(role, "verification")} primary={primary("verification")} api={api} onSaved={saved} />
            </div>
          </StagePanel>
          <StagePanel id="training" i={5} status={statusOf("training")}>
            <TrainingPanel training={data?.training ?? null} />
          </StagePanel>
        </div>
      </div>
    </div>
  );
}

const TRACKER_ID = "onboarding-tracker";

/** The five gates in order, each linking to its card; sticky beside the cards on wide screens. */
function Tracker({ stages, current, refreshedAt }: Readonly<{ stages: readonly Stage[]; current: StageId; refreshedAt: string | null }>) {
  const t = useTranslations("Onboarding");
  const fmt = useDateFormat();
  const done = stages.filter((s) => s.status === "done").length;
  return (
    <Land i={0} className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:sticky @[1100px]:top-24 @[1100px]:col-span-4" aria-labelledby={TRACKER_ID}>
      <header className="mb-2">
        <h2 id={TRACKER_ID} className="text-[17px] font-semibold tracking-[-0.015em]">{t("trackerTitle")}</h2>
        <p className="cb-faint text-[12.5px]">{t("trackerProgress", { done, total: stages.length })}</p>
      </header>
      <ol className="grid">
        {stages.map((s, n) => (
          <li key={s.id} className="border-t border-(--cb-line) first:border-t-0">
            <a
              href={`#${stageAnchor(s.id)}`}
              aria-current={s.id === current ? "step" : undefined}
              className={`-mx-2 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 rounded-2xl px-2 py-3 ${s.id === current ? "bg-(--cb-surface-2)" : ""}`}
            >
              <StageMark status={s.status} n={n + 1} />
              <span className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <span className="text-[14px] font-semibold">{t(`stage_${s.id}`)}</span>
                <StatusBadge status={s.status} />
              </span>
            </a>
          </li>
        ))}
      </ol>
      {refreshedAt === null ? (
        <p className="cb-muted mt-3 flex items-start gap-2 border-t border-(--cb-line) pt-3 text-[12.5px] leading-relaxed">
          <Unplug size={15} strokeWidth={1.6} aria-hidden="true" className="mt-0.5 flex-none" />
          {t("notConnected")}
        </p>
      ) : (
        <p className="cb-faint mt-3 border-t border-(--cb-line) pt-3 text-[12px]">
          <time dateTime={refreshedAt}>{t("refreshed", { time: fmt.moment(refreshedAt) })}</time>
        </p>
      )}
    </Land>
  );
}

function Skeleton() {
  const t = useTranslations("Onboarding");
  return (
    <div role="status" aria-label={t("loading")} className="@container">
      <div className="grid grid-cols-12 gap-4 max-sm:gap-3">
        <div className="cb-pane col-span-12 grid gap-3 p-5 @[1100px]:col-span-4" aria-hidden="true">
          <div className="cb-well h-5 w-40 animate-pulse rounded-full" />
          {["a", "b", "c", "d", "e"].map((k) => <div key={k} className="cb-well h-10 animate-pulse rounded-2xl" />)}
        </div>
        <div className="col-span-12 grid gap-4 @[1100px]:col-span-8" aria-hidden="true">
          <div className="cb-pane cb-hatch h-72 rounded-[22px]" />
          <div className="cb-pane cb-hatch h-32 rounded-[22px]" />
        </div>
      </div>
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
