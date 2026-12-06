import { Module } from "@nestjs/common";
import { IdentityService } from "./identity.service.js";
import { MeController } from "./me.controller.js";

/** Who the signed-in user is and which organization they act for (ADR 0008). */
@Module({
  controllers: [MeController],
  providers: [IdentityService],
  exports: [IdentityService],
})
export class IdentityModule {}
