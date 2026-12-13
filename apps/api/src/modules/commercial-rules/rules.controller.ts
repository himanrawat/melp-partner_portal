import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import {
  ApproveRuleSchema,
  CreateRuleSetSchema,
  DraftRuleSchema,
  ProposeCorrectionSchema,
  RuleDecisionSchema,
  type ApproveRule,
  type CreateRuleSet,
  type DraftRule,
  type ProposeCorrection,
  type RuleCorrectionView,
  type RuleDecision,
  type RuleImpact,
  type RuleSetsResponse,
  type RuleSetView,
  type RuleVersionView,
} from "@melp/contracts";
import { Public } from "../../platform/auth/public.decorator.js";
import { StaffActor } from "../../platform/auth/staff-actor.js";
import { StaffGuard } from "../../platform/auth/staff.guard.js";
import { ZodValidationPipe } from "../../platform/validation/zod-validation.pipe.js";
import { RulesService } from "./rules.service.js";

/** Commercial rules for Melp's admin app (docs/STAFF_API.md). Writes name the acting staff member. */
@Public()
@UseGuards(StaffGuard)
@Controller("staff/rules")
export class RulesController {
  constructor(private readonly rules: RulesService) {}

  @Get()
  list(): Promise<RuleSetsResponse> {
    return this.rules.list();
  }

  @Post("sets")
  @HttpCode(200)
  createSet(
    @StaffActor() actor: string,
    @Body(new ZodValidationPipe(CreateRuleSetSchema)) body: CreateRuleSet,
  ): Promise<RuleSetView> {
    return this.rules.createSet(body, actor);
  }

  @Post("sets/:setId/versions")
  @HttpCode(200)
  createDraft(
    @StaffActor() actor: string,
    @Param("setId", new ParseUUIDPipe()) setId: string,
    @Body(new ZodValidationPipe(DraftRuleSchema)) body: DraftRule,
  ): Promise<RuleVersionView> {
    return this.rules.createDraft(setId, body.payload, actor);
  }

  @Patch("versions/:versionId")
  editDraft(
    @StaffActor() actor: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Body(new ZodValidationPipe(DraftRuleSchema)) body: DraftRule,
  ): Promise<RuleVersionView> {
    return this.rules.editDraft(versionId, body.payload, actor);
  }

  @Post("versions/:versionId/submit")
  @HttpCode(200)
  submit(
    @StaffActor() actor: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
  ): Promise<RuleVersionView> {
    return this.rules.submit(versionId, actor);
  }

  @Get("versions/:versionId/impact")
  impact(@Param("versionId", new ParseUUIDPipe()) versionId: string): Promise<RuleImpact> {
    return this.rules.impact(versionId);
  }

  @Post("versions/:versionId/approve")
  @HttpCode(200)
  approve(
    @StaffActor() actor: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Body(new ZodValidationPipe(ApproveRuleSchema)) body: ApproveRule,
  ): Promise<RuleVersionView> {
    return this.rules.approve(versionId, body, actor);
  }

  @Post("versions/:versionId/reject")
  @HttpCode(200)
  reject(
    @StaffActor() actor: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Body(new ZodValidationPipe(RuleDecisionSchema)) body: RuleDecision,
  ): Promise<RuleVersionView> {
    return this.rules.reject(versionId, body.reasonCode, actor);
  }

  @Post("versions/:versionId/withdraw")
  @HttpCode(200)
  withdraw(
    @StaffActor() actor: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Body(new ZodValidationPipe(RuleDecisionSchema)) body: RuleDecision,
  ): Promise<RuleVersionView> {
    return this.rules.withdraw(versionId, body.reasonCode, actor);
  }

  @Post("corrections")
  @HttpCode(200)
  proposeCorrection(
    @StaffActor() actor: string,
    @Body(new ZodValidationPipe(ProposeCorrectionSchema)) body: ProposeCorrection,
  ): Promise<RuleCorrectionView> {
    return this.rules.proposeCorrection(body, actor);
  }

  @Post("corrections/:correctionId/apply")
  @HttpCode(200)
  applyCorrection(
    @StaffActor() actor: string,
    @Param("correctionId", new ParseUUIDPipe()) correctionId: string,
  ): Promise<RuleCorrectionView> {
    return this.rules.decideCorrection(correctionId, true, actor);
  }

  @Post("corrections/:correctionId/reject")
  @HttpCode(200)
  rejectCorrection(
    @StaffActor() actor: string,
    @Param("correctionId", new ParseUUIDPipe()) correctionId: string,
  ): Promise<RuleCorrectionView> {
    return this.rules.decideCorrection(correctionId, false, actor);
  }
}
