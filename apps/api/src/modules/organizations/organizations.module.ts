import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module.js";
import { IdentityModule } from "../identity/identity.module.js";
import { TeamController } from "./team.controller.js";
import { TeamService } from "./team.service.js";

/** The team: members, join requests and basic users (ADR 0012). */
@Module({ imports: [AuditModule, IdentityModule], controllers: [TeamController], providers: [TeamService] })
export class OrganizationsModule {}
