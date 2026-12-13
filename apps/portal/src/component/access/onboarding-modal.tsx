"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { OnboardingResponse } from "@melp/contracts";
import { useRouter } from "../../i18n/navigation";
import { Land } from "../../components/corbel/components/land";
import { useSignOut } from "../../components/shell/sign-out-button";
import { ApplicationForm } from "../onboarding/application-form";
import { initialValues } from "../onboarding/application-fields";
import { onboardingApi, type OnboardingApi } from "../onboarding/onboarding-api";
import { modalStep, setupSteps, type ModalStep } from "../onboarding/modal-steps";
import { AgreementStep, IntroVideoStep, PayoutStep } from "../onboarding/setup-steps";
import type { StepProgress } from "../onboarding/step-frame";

const TITLE_ID = "onboarding-modal-title";
/** The work email comes from sign-up and is the account's identity, so the form shows it without letting it change. */
const LOCKED_FIELDS = ["workEmail"] as const;

type Props = Readonly<{
  name: string;
  email: string;
  onboarding: OnboardingResponse;
  /** The onboarding endpoints; the dev preview passes an in-memory stand-in. */
  api?: OnboardingApi;
  /** Runs after "Save and sign out" or "Sign out"; signs out unless the dev preview replaces it. */
  onLeave?: () => Promise<void>;
  /**
   * Runs when the modal has nothing more to ask: the application waits for
   * Melp, or setup is finished. Reads the account's gate again unless replaced.
   */
  onDone?: () => void;
}>;

/**
 * Onboarding as a modal over the dimmed, blurred workspace (ADR 0011, ADR
 * 0013). Before Melp approves: the application in two screens. Once
 * approved: the partner agreement, payout details (or "Add later") and, when
 * one is configured, a short introduction video. Answers given earlier fill
 * the later steps. It cannot be closed; signing out is the way out. The card
 * is opaque (`--m-float`), never the translucent glass of `cb-pane`.
 */
export function OnboardingModal({ name, email, onboarding, api = onboardingApi, onLeave, onDone }: Props) {
  const t = useTranslations("Access");
  const tOnboarding = useTranslations("Onboarding");
  const router = useRouter();
  const [data, setData] = useState(onboarding);
  const [setupFinished, setSetupFinished] = useState(false);
  const [signOut, signingOut] = useSignOut();
  const leave = onLeave ?? signOut;
  // The account's gate is read again: the waiting screen, or the workspace once setup is done.
  const done = onDone ?? (() => router.refresh());
  const step = modalStep(data, setupFinished);

  /** A setup answer went through: on to the next step, the video, or the workspace. */
  const saved = (next: OnboardingResponse) => {
    setData(next);
    if (modalStep(next, false) !== "done") return;
    if (next.introVideoUrl) setSetupFinished(true);
    else done();
  };
  const steps = setupSteps(data);
  const progressAt = (id: ModalStep): StepProgress => ({
    labels: steps.map((s) => tOnboarding(`setupStep_${s}`)),
    current: Math.max(
      0,
      steps.findIndex((s) => s === id),
    ),
  });
  const common = {
    data,
    api,
    titleId: TITLE_ID,
    onLeave: () => void leave(),
    leaving: signingOut,
    onSaved: saved,
  } as const;

  const content = () => {
    switch (step) {
      case "application": {
        const draft = data.application.status === "draft" ? data.application.draft : null;
        return (
          <ApplicationForm
            titleId={TITLE_ID}
            tracks={data.tracks}
            initial={initialValues(draft, { name, email }, data.tracks)}
            locked={LOCKED_FIELDS}
            api={api}
            // Melp may already have approved (a partner Melp created): setup continues here; otherwise the request waits.
            onSent={(next) => (next.application.status === "approved" ? setData(next) : done())}
            leave={{ label: t("saveAndSignOut"), onLeave: leave }}
          />
        );
      }
      case "agreement":
        return <AgreementStep key="agreement" {...common} progress={progressAt("agreement")} />;
      case "payout":
        return <PayoutStep key="payout" {...common} progress={progressAt("payout")} />;
      case "intro":
        return (
          data.introVideoUrl && (
            <IntroVideoStep url={data.introVideoUrl} titleId={TITLE_ID} progress={progressAt("intro")} onDone={done} />
          )
        );
      case "done":
        return null;
    }
  };

  return (
    <Land
      immediate
      as="div"
      role="dialog"
      aria-modal="true"
      aria-labelledby={TITLE_ID}
      className="flex max-h-[calc(100dvh-3rem)] w-full max-w-160 flex-col overflow-hidden rounded-[20px] bg-(--m-float) shadow-(--m-shadow-pop) max-sm:max-h-[calc(100dvh-2rem)]"
    >
      {content()}
    </Land>
  );
}
