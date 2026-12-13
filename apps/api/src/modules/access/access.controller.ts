import {
  Body,
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Get,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  AcceptPartnerRequestSchema,
  ChangePasswordRequestSchema,
  CreatePartnerRequestSchema,
  RejectPayoutRequestSchema,
  SignUpRequestSchema,
  UpdateMembershipRequestSchema,
  UpdateOrganizationRequestSchema,
  type ChangePasswordRequest,
  type CreatePartnerResponse,
  type PartnerRequestsResponse,
  type SignUpRequest,
  type StaffApplicationResponse,
  type StaffMembersResponse,
  type StaffOrganization,
  type StaffOrganizationsResponse,
  type StaffSetupResponse,
  type RejectPayoutRequest,
  type UpdateMembershipRequest,
  type UpdateOrganizationRequest,
} from "@melp/contracts";
import { fromNodeHeaders } from "better-auth/node";
import type { Request, Response } from "express";
import type { z } from "zod";
import { Identity, type RequestIdentity } from "../../platform/auth/identity.js";
import { Public } from "../../platform/auth/public.decorator.js";
import { StaffGuard } from "../../platform/auth/staff.guard.js";
import { ApiError } from "../../platform/errors/api-error.js";
import { ZodValidationPipe } from "../../platform/validation/zod-validation.pipe.js";
import { AccessService } from "./access.service.js";

/** POST /sign-up: self sign-up through the company-domain check (ADR 0010). */
@Controller("sign-up")
export class SignUpController {
  constructor(private readonly access: AccessService) {}

  @Public()
  @Post()
  @HttpCode(200)
  async signUp(
    @Body(new ZodValidationPipe(SignUpRequestSchema)) body: SignUpRequest,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ ok: true }> {
    const signedIn = await this.access.signUp(body, fromNodeHeaders(req.headers));
    if (!signedIn.ok)
      throw new ApiError("internal_error", "The account was created but could not be signed in. Sign in to continue.");
    for (const cookie of signedIn.headers.getSetCookie()) res.append("set-cookie", cookie);
    return { ok: true };
  }
}

/** POST /me/password: replaces a temporary (or any) password. */
@Controller("me")
export class PasswordController {
  constructor(private readonly access: AccessService) {}

  @Post("password")
  @HttpCode(204)
  async changePassword(
    @Identity() identity: RequestIdentity,
    @Body(new ZodValidationPipe(ChangePasswordRequestSchema)) body: ChangePasswordRequest,
    @Req() req: Request,
  ): Promise<void> {
    await this.access.changePassword(identity, fromNodeHeaders(req.headers), body);
  }
}

/** The Melp staff API, for Melp's external admin app (ADR 0007, ADR 0010). */
@Public()
@UseGuards(StaffGuard)
@Controller("staff")
export class StaffController {
  constructor(private readonly access: AccessService) {}

  @Get("partner-requests")
  partnerRequests(): Promise<PartnerRequestsResponse> {
    return this.access.partnerRequests();
  }

  @Post("partner-requests/:userId/accept")
  @HttpCode(204)
  accept(
    @Param("userId", new ParseUUIDPipe()) userId: string,
    @Body(new ZodValidationPipe(AcceptPartnerRequestSchema)) body: z.output<typeof AcceptPartnerRequestSchema>,
  ): Promise<void> {
    return this.access.accept(userId, body);
  }

  @Post("partner-requests/:userId/decline")
  @HttpCode(204)
  decline(@Param("userId", new ParseUUIDPipe()) userId: string): Promise<void> {
    return this.access.decline(userId);
  }

  @Get("organizations")
  organizations(): Promise<StaffOrganizationsResponse> {
    return this.access.organizations();
  }

  @Get("organizations/:organizationId/members")
  members(@Param("organizationId", new ParseUUIDPipe()) organizationId: string): Promise<StaffMembersResponse> {
    return this.access.members(organizationId);
  }

  @Get("organizations/:organizationId/setup")
  setup(@Param("organizationId", new ParseUUIDPipe()) organizationId: string): Promise<StaffSetupResponse> {
    return this.access.setup(organizationId);
  }

  @Post("organizations/:organizationId/payout/verify")
  @HttpCode(204)
  verifyPayout(@Param("organizationId", new ParseUUIDPipe()) organizationId: string): Promise<void> {
    return this.access.decidePayout(organizationId, { verified: true });
  }

  @Post("organizations/:organizationId/payout/reject")
  @HttpCode(204)
  rejectPayout(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body(new ZodValidationPipe(RejectPayoutRequestSchema)) body: RejectPayoutRequest,
  ): Promise<void> {
    return this.access.decidePayout(organizationId, { verified: false, reason: body.reason });
  }

  @Get("organizations/:organizationId/application")
  application(@Param("organizationId", new ParseUUIDPipe()) organizationId: string): Promise<StaffApplicationResponse> {
    return this.access.application(organizationId);
  }

  @Patch("organizations/:organizationId")
  updateOrganization(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body(new ZodValidationPipe(UpdateOrganizationRequestSchema)) body: UpdateOrganizationRequest,
  ): Promise<StaffOrganization> {
    return this.access.updateOrganization(organizationId, body);
  }

  @Patch("organizations/:organizationId/members/:userId")
  @HttpCode(204)
  updateMembership(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("userId", new ParseUUIDPipe()) userId: string,
    @Body(new ZodValidationPipe(UpdateMembershipRequestSchema)) body: UpdateMembershipRequest,
  ): Promise<void> {
    return this.access.updateMembership(organizationId, userId, body);
  }

  @Post("partners")
  @HttpCode(200)
  createPartner(
    @Body(new ZodValidationPipe(CreatePartnerRequestSchema)) body: z.output<typeof CreatePartnerRequestSchema>,
  ): Promise<CreatePartnerResponse> {
    return this.access.createPartner(body);
  }
}
