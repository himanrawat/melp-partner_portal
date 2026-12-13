import { Module } from "@nestjs/common";
import { ApplicationsModule } from "../applications/applications.module.js";
import { AuditModule } from "../audit/audit.module.js";
import { StaffGuard } from "../../platform/auth/staff.guard.js";
import { PasswordController, SignUpController, StaffController } from "./access.controller.js";
import { AccessService } from "./access.service.js";

/** Partner access: self sign-up, password change and the Melp staff API (ADR 0010). */
@Module({
  imports: [ApplicationsModule, AuditModule],
  controllers: [SignUpController, PasswordController, StaffController],
  providers: [AccessService, StaffGuard],
})
export class AccessModule {}
