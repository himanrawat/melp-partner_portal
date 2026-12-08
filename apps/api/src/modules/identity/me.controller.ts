import { Body, Controller, Get, Put } from "@nestjs/common";
import {
  type MemberOrganization,
  type MeResponse,
  type MyOrganizationsResponse,
  type SetActiveOrganizationRequest,
  SetActiveOrganizationRequestSchema,
} from "@melp/contracts";
import { Identity, type RequestIdentity } from "../../platform/auth/identity.js";
import { ZodValidationPipe } from "../../platform/validation/zod-validation.pipe.js";
import { IdentityService } from "./identity.service.js";

/** The signed-in user. Sign-up, sign-in and sign-out are Better Auth's routes under /api/auth. */
@Controller("me")
export class MeController {
  constructor(private readonly identity: IdentityService) {}

  @Get()
  me(@Identity() identity: RequestIdentity): Promise<MeResponse> {
    return this.identity.me(identity);
  }

  @Get("organizations")
  async organizations(@Identity() identity: RequestIdentity): Promise<MyOrganizationsResponse> {
    return { organizations: await this.identity.organizations(identity) };
  }

  @Put("active-organization")
  setActiveOrganization(
    @Identity() identity: RequestIdentity,
    @Body(new ZodValidationPipe(SetActiveOrganizationRequestSchema)) body: SetActiveOrganizationRequest,
  ): Promise<MemberOrganization> {
    return this.identity.setActiveOrganization(identity, body.organizationId);
  }
}
