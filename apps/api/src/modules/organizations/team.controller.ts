import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from "@nestjs/common";
import {
  AcceptJoinRequestSchema,
  AddMemberRequestSchema,
  RoleChangeRequestSchema,
  type AcceptJoinRequest,
  type AddMemberRequest,
  type AddMemberResponse,
  type RoleChangeRequest,
  type TeamResponse,
} from "@melp/contracts";
import { Identity, type RequestIdentity } from "../../platform/auth/identity.js";
import { ZodValidationPipe } from "../../platform/validation/zod-validation.pipe.js";
import { TeamService } from "./team.service.js";

/** The active organization's team (ADR 0012). */
@Controller("team")
export class TeamController {
  constructor(private readonly team: TeamService) {}

  @Get()
  list(@Identity() identity: RequestIdentity): Promise<TeamResponse> {
    return this.team.list(identity);
  }

  @Post("members")
  @HttpCode(200)
  addMember(
    @Identity() identity: RequestIdentity,
    @Body(new ZodValidationPipe(AddMemberRequestSchema)) body: AddMemberRequest,
  ): Promise<AddMemberResponse> {
    return this.team.addMember(identity, body);
  }

  @Patch("members/:membershipId")
  changeRole(
    @Identity() identity: RequestIdentity,
    @Param("membershipId", new ParseUUIDPipe()) membershipId: string,
    @Body(new ZodValidationPipe(RoleChangeRequestSchema)) body: RoleChangeRequest,
  ): Promise<TeamResponse> {
    return this.team.changeRole(identity, membershipId, body.role);
  }

  @Post("join-requests/:membershipId/accept")
  @HttpCode(200)
  accept(
    @Identity() identity: RequestIdentity,
    @Param("membershipId", new ParseUUIDPipe()) membershipId: string,
    @Body(new ZodValidationPipe(AcceptJoinRequestSchema)) body: AcceptJoinRequest,
  ): Promise<TeamResponse> {
    return this.team.acceptJoinRequest(identity, membershipId, body.role);
  }

  @Post("join-requests/:membershipId/decline")
  @HttpCode(200)
  decline(
    @Identity() identity: RequestIdentity,
    @Param("membershipId", new ParseUUIDPipe()) membershipId: string,
  ): Promise<TeamResponse> {
    return this.team.declineJoinRequest(identity, membershipId);
  }
}
