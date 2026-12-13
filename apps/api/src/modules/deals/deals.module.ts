import { Module } from "@nestjs/common";
import { StaffGuard } from "../../platform/auth/staff.guard.js";
import { AuditModule } from "../audit/audit.module.js";
import { CommercialRulesModule } from "../commercial-rules/commercial-rules.module.js";
import { IdentityModule } from "../identity/identity.module.js";
import { DealsController, StaffDealsController } from "./deals.controller.js";
import { DealsService } from "./deals.service.js";
import { StaffDealsService } from "./staff-deals.service.js";

/** Deals and referrals (docs/PHASES.md B-4): partner registration and Melp's review. */
@Module({
  imports: [AuditModule, CommercialRulesModule, IdentityModule],
  controllers: [DealsController, StaffDealsController],
  providers: [DealsService, StaffDealsService, StaffGuard],
})
export class DealsModule {}
