import { Controller, Get } from "@nestjs/common";
import type { ActionsResponse } from "@melp/contracts";
import { Identity, type RequestIdentity } from "../../platform/auth/identity.js";
import { ActionsService } from "./actions.service.js";

/** Home's Action Center (docs/PHASES.md B-1). */
@Controller("actions")
export class ActionsController {
  constructor(private readonly actions: ActionsService) {}

  @Get()
  list(@Identity() identity: RequestIdentity): Promise<ActionsResponse> {
    return this.actions.list(identity);
  }
}
