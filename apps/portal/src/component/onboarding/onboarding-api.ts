import {
  OnboardingResponseSchema,
  type AgreementAcceptance,
  type ApplicationAnswers,
  type ApplicationDraft,
  type OnboardingResponse,
  type PayoutDetails,
} from "@melp/contracts";
import { apiSend } from "../../lib/api/client";
import type { ApiResult } from "../../lib/api/result";

/**
 * Every onboarding change the portal can ask for (ADR 0011, ADR 0013). Each
 * returns the API's new record; the caller keeps what the person typed
 * unless the result is ok.
 */
export type OnboardingApi = Readonly<{
  saveDraft: (draft: ApplicationDraft) => Promise<ApiResult<OnboardingResponse>>;
  submitApplication: (answers: ApplicationAnswers) => Promise<ApiResult<OnboardingResponse>>;
  acceptAgreement: (acceptance: AgreementAcceptance) => Promise<ApiResult<OnboardingResponse>>;
  sendPayout: (details: PayoutDetails) => Promise<ApiResult<OnboardingResponse>>;
  /** "Add later": the workspace opens without payout details. */
  deferPayout: () => Promise<ApiResult<OnboardingResponse>>;
}>;

export const onboardingApi: OnboardingApi = {
  saveDraft: (draft) => apiSend("PUT", "/onboarding/application", draft, OnboardingResponseSchema),
  submitApplication: (answers) => apiSend("POST", "/onboarding/application/submit", answers, OnboardingResponseSchema),
  acceptAgreement: (acceptance) => apiSend("POST", "/onboarding/agreement", acceptance, OnboardingResponseSchema),
  sendPayout: (details) => apiSend("PUT", "/onboarding/payout", details, OnboardingResponseSchema),
  deferPayout: () => apiSend("POST", "/onboarding/payout/later", {}, OnboardingResponseSchema),
};

/** Message key (namespace Onboarding) explaining why a change did not go through. */
export type FailureKey = "failSession" | "failDenied" | "failConflict" | "failUnavailable";

export function failureKey(result: Exclude<ApiResult<unknown>, { kind: "ok" }>): FailureKey {
  if (result.kind === "unauthenticated") return "failSession";
  if (result.kind === "unavailable") return "failUnavailable";
  if (result.status === 403) return "failDenied";
  if (result.status === 409) return "failConflict";
  return "failUnavailable";
}
