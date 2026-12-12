import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module.js";
import { TeamController } from "./team.controller.js";
import { TeamService } from "./team.service.js";

/** Organization membership reads; later team writes belong here too. */
@Module({ imports: [IdentityModule], controllers: [TeamController], providers: [TeamService] })
export class OrganizationsModule {}
