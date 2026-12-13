import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module.js";
import { AuditController } from "./audit.controller.js";
import { AuditService, AuditWriter } from "./audit.service.js";

@Module({
  imports: [IdentityModule],
  controllers: [AuditController],
  providers: [AuditService, AuditWriter],
  exports: [AuditWriter],
})
export class AuditModule {}
