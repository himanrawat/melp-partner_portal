import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module.js";
import { ActionsController } from "./actions.controller.js";
import { ActionsService } from "./actions.service.js";

/** Notifications: Home's Action Center items (docs/PHASES.md B-1). */
@Module({ imports: [IdentityModule], controllers: [ActionsController], providers: [ActionsService] })
export class NotificationsModule {}
