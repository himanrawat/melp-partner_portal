import { Injectable } from "@nestjs/common";
import type { ActionsResponse } from "@melp/contracts";
import type { RequestIdentity } from "../../platform/auth/identity.js";
import { IdentityService } from "../identity/identity.public.js";

/**
 * The Action Center for the signed-in member of the active organization.
 * B-1 has no action sources: the list is empty. Each later B-phase adds its
 * own source here (docs/PHASES.md, Module map "Cross-module completion").
 */
@Injectable()
export class ActionsService {
  constructor(private readonly identity: IdentityService) {}

  async list(identity: RequestIdentity): Promise<ActionsResponse> {
    // Refuses (403) anyone who is not an active member of the organization they act for.
    await this.identity.tenantContext(identity);
    return { items: [], refreshedAt: new Date().toISOString() };
  }
}
