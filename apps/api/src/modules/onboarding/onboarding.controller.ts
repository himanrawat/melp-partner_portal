import { Body, Controller, Get, HttpCode, Post, Put } from "@nestjs/common";
import {
  AgreementAcceptanceSchema,
  ApplicationAnswersSchema,
  ApplicationDraftSchema,
  PayoutDetailsSchema,
  type AgreementAcceptance,
  type ApplicationAnswers,
  type ApplicationDraft,
  type OnboardingResponse,
  type PayoutDetails,
} from "@melp/contracts";
import { Identity, type RequestIdentity } from "../../platform/auth/identity.js";
import { ZodValidationPipe } from "../../platform/validation/zod-validation.pipe.js";
import { OnboardingService } from "./onboarding.service.js";

/** The partner application, agreement, payout details and onboarding progress (ADR 0011, ADR 0013). */
@Controller("onboarding")
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingService) {}

  @Get()
  get(@Identity() identity: RequestIdentity): Promise<OnboardingResponse> {
    return this.onboarding.get(identity);
  }

  @Put("application")
  saveDraft(
    @Identity() identity: RequestIdentity,
    @Body(new ZodValidationPipe(ApplicationDraftSchema)) body: ApplicationDraft,
  ): Promise<OnboardingResponse> {
    return this.onboarding.saveDraft(identity, body);
  }

  @Post("application/submit")
  @HttpCode(200)
  submit(
    @Identity() identity: RequestIdentity,
    @Body(new ZodValidationPipe(ApplicationAnswersSchema)) body: ApplicationAnswers,
  ): Promise<OnboardingResponse> {
    return this.onboarding.submit(identity, body);
  }

  @Post("agreement")
  @HttpCode(200)
  acceptAgreement(
    @Identity() identity: RequestIdentity,
    @Body(new ZodValidationPipe(AgreementAcceptanceSchema)) body: AgreementAcceptance,
  ): Promise<OnboardingResponse> {
    return this.onboarding.acceptAgreement(identity, body);
  }

  @Put("payout")
  sendPayout(
    @Identity() identity: RequestIdentity,
    @Body(new ZodValidationPipe(PayoutDetailsSchema)) body: PayoutDetails,
  ): Promise<OnboardingResponse> {
    return this.onboarding.sendPayout(identity, body);
  }

  @Post("payout/later")
  @HttpCode(200)
  deferPayout(@Identity() identity: RequestIdentity): Promise<OnboardingResponse> {
    return this.onboarding.deferPayout(identity);
  }
}
