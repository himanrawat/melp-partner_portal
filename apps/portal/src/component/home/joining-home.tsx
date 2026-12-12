"use client";

import { useTranslations } from "next-intl";
import type { MeResponse } from "@melp/contracts";
import type { OnboardingResponse } from "@melp/contracts/draft";
import { settingsHref, type PageId, type PartnerRole } from "../../components/shell/nav";
import { ActionCenter, type ActionsState } from "../../components/home/action-center/action-center";
import { canAct, currentStage, stagesOf, type StageStatus } from "../onboarding/stages";
import { SetupCard, UnlocksCard, Welcome, type JourneyStep, type StepState, type Unlock } from "./setup-journey";

type Approval = MeResponse["user"]["approvalStatus"];

function stepState(status: StageStatus, isCurrent: boolean): StepState {
  switch (status) {
    case "done": return "done";
    case "action": return isCurrent ? "current" : "upcoming";
    case "waiting": return "waiting";
    case "blocked": return "blocked";
    case "locked":
    case "unknown":
      return "upcoming";
  }
}

/**
 * The onboarding gates as journey steps, for roles that onboard: who does
 * each, and for the step in hand the way in (Settings, Partner setup) or why
 * there is none. Without an onboarding source the application is the place
 * to start and later gates are simply ahead, never "done".
 */
function useOnboardingSteps(data: OnboardingResponse | null, role: PartnerRole, org: string): readonly JourneyStep[] {
  const t = useTranslations("Home");
  const tOnboarding = useTranslations("Onboarding");
  const stages = stagesOf(data);
  const current = currentStage(stages);
  return stages.map((s) => {
    const state = stepState(s.status, s.id === current);
    const owner = s.id === "approval" ? "melp" : "you";
    const step = { id: s.id, title: tOnboarding(`stage_${s.id}`), body: t(`journey_${s.id}`, { org }), state, owner } as const;
    if (state === "waiting") return { ...step, note: t("stepWaiting") };
    if (state !== "current" && state !== "blocked") return step;
    if (!canAct(role, s.id)) return { ...step, note: t("stepNotYours") };
    return { ...step, action: { href: settingsHref("setup", s.id), label: t(state === "blocked" ? "stepSeeWhy" : `start_${s.id}`) } };
  });
}

const REVIEW_STATE: Readonly<Record<Approval, StepState>> = { approved: "done", pending: "waiting", rejected: "blocked" };

/** For roles without onboarding: the account exists, Melp reviews it, then work opens. */
function useAccountSteps(approval: Approval): readonly JourneyStep[] {
  const t = useTranslations("Home");
  const review = REVIEW_STATE[approval];
  let note: string | undefined;
  if (review === "waiting") note = t("stepWaiting");
  if (review === "blocked") note = t("rejected");
  return [
    { id: "account", title: t("signedInStep"), body: t("journey_account"), state: "done", owner: "you" },
    { id: "review", title: t("reviewStep"), body: t("journey_review"), state: review, owner: "melp", note },
  ];
}

export type JoiningProps = Readonly<{
  name: string;
  org: string;
  role: PartnerRole;
  approval: Approval;
  /** The onboarding record for roles that onboard (null while not known); undefined for roles that don't. */
  record: OnboardingResponse | null | undefined;
  sections: readonly Unlock[];
  pages: readonly PageId[];
  actions: ActionsState;
  onRetryActions?: () => void;
}>;

function useJourney({ org, role, approval, record }: Pick<JoiningProps, "org" | "role" | "approval" | "record">) {
  const onboardingSteps = useOnboardingSteps(record ?? null, role, org);
  const accountSteps = useAccountSteps(approval);
  return record === undefined ? accountSteps : onboardingSteps;
}

/** The first-run screen for a partner who is joining, before Home. */
export function JoiningWelcome(props: JoiningProps & Readonly<{ onDone: () => void }>) {
  const t = useTranslations("Home");
  const steps = useJourney(props);
  return (
    <Welcome
      name={props.name}
      lead={t(props.record === undefined ? "welcomeAccountLead" : "welcomeLead", { org: props.org })}
      steps={steps}
      finale={{ title: t("journeyWorkTitle"), body: t("journeyWorkBody") }}
      onDone={props.onDone}
    />
  );
}

/** Home while joining: where setup stands and the one next step, what opens after approval, then the Action Center. */
export function JoiningHome(props: JoiningProps) {
  const t = useTranslations("Home");
  const steps = useJourney(props);
  // An empty Action Center points at the setup card only when the reader has a step to start there.
  const emptyContext = steps.some((s) => s.action) ? "setup" : "waiting";
  return (
    <>
      <SetupCard title={t(props.record === undefined ? "setupAccountTitle" : "setupTitle")} steps={steps} />
      <UnlocksCard sections={props.sections} />
      <ActionCenter i={3} state={props.actions} role={props.role} pages={props.pages} onRetry={props.onRetryActions} emptyContext={emptyContext} />
    </>
  );
}
