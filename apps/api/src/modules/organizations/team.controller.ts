import { Controller, Get } from "@nestjs/common";
import type { TeamResponse } from "@melp/contracts/draft";
import { Identity, type RequestIdentity } from "../../platform/auth/identity.js";
import { TeamService } from "./team.service.js";

@Controller("team")
export class TeamController {
  constructor(private readonly team: TeamService) {}

  @Get()
  list(@Identity() identity: RequestIdentity): Promise<TeamResponse> {
    return this.team.list(identity);
  }
}
