import { Module } from "@nestjs/common";
import { ApplicationsModule } from "../applications/applications.module.js";
import { AuditModule } from "../audit/audit.module.js";
import { IdentityModule } from "../identity/identity.module.js";
import { OnboardingController } from "./onboarding.controller.js";
import { OnboardingService } from "./onboarding.service.js";

/** The partner's onboarding: the application now, the later gates in B-2 (ADR 0011). */
@Module({
  imports: [ApplicationsModule, AuditModule, IdentityModule],
  controllers: [OnboardingController],
  providers: [OnboardingService],
})
export class OnboardingModule {}
