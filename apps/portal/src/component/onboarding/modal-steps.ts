import type { OnboardingResponse } from "@melp/contracts";

/** What the onboarding modal shows (ADR 0013). */
export type ModalStep = "application" | "agreement" | "payout" | "intro" | "done";

/**
 * The step for this record. `setupFinished`: the payout answer went through
 * in this visit, so the introduction video (when configured) comes next.
 * A sent application that waits for Melp is "done": the waiting screen
 * replaces the modal.
 */
export function modalStep(data: OnboardingResponse, setupFinished: boolean): ModalStep {
  if (data.application.status === "not_started" || data.application.status === "draft") return "application";
  if (data.application.status !== "approved") return "done";
  if (data.agreement.status === "ready") return "agreement";
  if (data.payout?.status === "not_started") return "payout";
  return setupFinished && data.introVideoUrl ? "intro" : "done";
}

/** The steps after approval, for the modal's progress bar; the video only when one is configured. */
export function setupSteps(data: OnboardingResponse): readonly ("agreement" | "payout" | "intro")[] {
  return data.introVideoUrl ? ["agreement", "payout", "intro"] : ["agreement", "payout"];
}
