import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from "@nestjs/common";
import {
  DealListQuerySchema,
  FavoriteRequestSchema,
  RegisterRequestSchema,
  StaffDealListQuerySchema,
  StaffDecisionSchema,
  type DealDetail,
  type DealListResponse,
  type FavoriteRequest,
  type RegisterRequest,
  type StaffDealDetail,
  type StaffDealsResponse,
  type StaffDecision,
} from "@melp/contracts";
import type { z } from "zod";
import { Identity, type RequestIdentity } from "../../platform/auth/identity.js";
import { Public } from "../../platform/auth/public.decorator.js";
import { StaffActor } from "../../platform/auth/staff-actor.js";
import { StaffGuard } from "../../platform/auth/staff.guard.js";
import { ZodValidationPipe } from "../../platform/validation/zod-validation.pipe.js";
import { DealsService } from "./deals.service.js";
import { StaffDealsService } from "./staff-deals.service.js";

/** The active organization's deals and referrals (docs/PHASES.md B-4). */
@Controller("deals")
export class DealsController {
  constructor(private readonly deals: DealsService) {}

  @Get()
  list(
    @Identity() identity: RequestIdentity,
    @Query(new ZodValidationPipe(DealListQuerySchema)) query: z.output<typeof DealListQuerySchema>,
  ): Promise<DealListResponse> {
    return this.deals.list(identity, { tab: query.tab, status: query.status ?? null, q: query.q ?? null });
  }

  @Get(":id")
  get(@Identity() identity: RequestIdentity, @Param("id", new ParseUUIDPipe()) id: string): Promise<DealDetail> {
    return this.deals.get(identity, id);
  }

  @Post()
  @HttpCode(201)
  register(
    @Identity() identity: RequestIdentity,
    @Body(new ZodValidationPipe(RegisterRequestSchema)) body: RegisterRequest,
  ): Promise<DealDetail> {
    return this.deals.register(identity, body);
  }

  @Put(":id/favorite")
  favorite(
    @Identity() identity: RequestIdentity,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(FavoriteRequestSchema)) body: FavoriteRequest,
  ): Promise<DealDetail> {
    return this.deals.setFavorite(identity, id, body.favorite);
  }
}

/** Melp staff review deals and referrals (docs/STAFF_API.md). Writes name the acting staff member. */
@Public()
@UseGuards(StaffGuard)
@Controller("staff/deals")
export class StaffDealsController {
  constructor(private readonly deals: StaffDealsService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(StaffDealListQuerySchema)) query: z.output<typeof StaffDealListQuerySchema>,
  ): Promise<StaffDealsResponse> {
    return this.deals.list(query.status ?? null);
  }

  @Get(":id")
  detail(@Param("id", new ParseUUIDPipe()) id: string): Promise<StaffDealDetail> {
    return this.deals.detail(id);
  }

  @Post(":id/review")
  @HttpCode(200)
  review(@StaffActor() actor: string, @Param("id", new ParseUUIDPipe()) id: string): Promise<StaffDealDetail> {
    return this.deals.startReview(id, actor);
  }

  @Post(":id/decision")
  @HttpCode(200)
  decide(
    @StaffActor() actor: string,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(StaffDecisionSchema)) body: StaffDecision,
  ): Promise<StaffDealDetail> {
    return this.deals.decide(id, body, actor);
  }
}
