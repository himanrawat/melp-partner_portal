import {
  OnboardingResponseSchema,
  SigningSessionSchema,
  type ApplicationAnswers,
  type ApplicationDraft,
  type BankSubmission,
  type OnboardingResponse,
  type SigningSession,
  type TaxSubmission,
} from "@melp/contracts/draft";
import { apiSend } from "../../lib/api/client";
import type { ApiResult } from "../../lib/api/result";

/**
 * Every onboarding change the portal can ask for. Each returns the API's
 * result; the caller keeps what the person typed unless the result is ok.
 * The endpoints are the draft ones in @melp/contracts/draft (onboarding.ts);
 * until backend phase B-2 builds them, each call fails and progress stays.
 */
export type OnboardingApi = Readonly<{
  saveDraft: (draft: ApplicationDraft) => Promise<ApiResult<OnboardingResponse>>;
  submitApplication: (answers: ApplicationAnswers) => Promise<ApiResult<OnboardingResponse>>;
  startSigning: () => Promise<ApiResult<SigningSession>>;
  submitTax: (tax: TaxSubmission) => Promise<ApiResult<OnboardingResponse>>;
  submitBank: (bank: BankSubmission) => Promise<ApiResult<OnboardingResponse>>;
}>;

export const onboardingApi: OnboardingApi = {
  saveDraft: (draft) => apiSend("PUT", "/onboarding/application", draft, OnboardingResponseSchema),
  submitApplication: (answers) => apiSend("POST", "/onboarding/application/submit", answers, OnboardingResponseSchema),
  startSigning: () => apiSend("POST", "/onboarding/agreement/signing", {}, SigningSessionSchema),
  submitTax: (tax) => apiSend("PUT", "/onboarding/verification/tax", tax, OnboardingResponseSchema),
  submitBank: (bank) => apiSend("PUT", "/onboarding/verification/bank", bank, OnboardingResponseSchema),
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
