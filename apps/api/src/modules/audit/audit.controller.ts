import { Controller, Get } from "@nestjs/common";
import type { AuditEventsResponse } from "@melp/contracts";
import { Identity, type RequestIdentity } from "../../platform/auth/identity.js";
import { AuditService } from "./audit.service.js";

@Controller("audit-events")
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  list(@Identity() identity: RequestIdentity): Promise<AuditEventsResponse> {
    return this.audit.list(identity);
  }
}
