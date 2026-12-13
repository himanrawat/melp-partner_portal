import { Module } from "@nestjs/common";
import { StaffGuard } from "../../platform/auth/staff.guard.js";
import { AuditModule } from "../audit/audit.module.js";
import { RuleResolver } from "./rule-resolver.js";
import { RulesController } from "./rules.controller.js";
import { RulesService } from "./rules.service.js";

/** Commercial rules (ADR 0002): the staff lifecycle and the resolver other modules read approved rules with. */
@Module({
  imports: [AuditModule],
  controllers: [RulesController],
  providers: [RulesService, RuleResolver, StaffGuard],
  exports: [RuleResolver],
})
export class CommercialRulesModule {}
