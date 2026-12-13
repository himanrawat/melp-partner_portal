import { Injectable } from "@nestjs/common";
import {
  DealDetailSchema,
  DealListResponseSchema,
  DealSubmitted,
  type DealDetail,
  type DealKind,
  type DealListResponse,
  type DealStatus,
  type DealTab,
  type Eligibility,
  type RegisterRequest,
} from "@melp/contracts";
import { schema } from "@melp/db";
import { and, eq, sql } from "drizzle-orm";
import type { RequestIdentity } from "../../platform/auth/identity.js";
import { Database, type Tx } from "../../platform/database/database.js";
import type { TenantContext } from "../../platform/database/tenant-context.js";
import { ApiError } from "../../platform/errors/api-error.js";
import { OutboxWriter } from "../../platform/outbox/outbox-writer.js";
import { AuditWriter } from "../audit/audit.public.js";
import { businessDaysDue, RuleResolver } from "../commercial-rules/commercial-rules.public.js";
import { IdentityService } from "../identity/identity.public.js";
import {
  activityOf,
  detailOf,
  DEAL_ROWS,
  REFERRAL_ROWS,
  type DealRow,
  type SummaryRow,
  summaryOf,
} from "./deal-rows.js";

const { dealActivity, dealFavorite, dealRegistration, partnerApplication, referral } = schema;

export type DealListQuery = Readonly<{ tab: DealTab; status: DealStatus | null; q: string | null }>;

const READ = "deals.read";
const REGISTER = "deals.register";
const noDeal = () => new ApiError("not_found", "There is no such deal or referral.");

/** A LIKE pattern matching `text` anywhere, with LIKE's own wildcards taken literally. */
const containing = (text: string) => `%${text.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_")}%`;

/**
 * Deals and referrals for the active organization's members (docs/PHASES.md
 * B-4). Row-level security keeps every query to the organization; the role
 * check here decides who may read and register. The review target comes from
 * the approved deal policy and business calendar in force at submission, or
 * stays empty while none is approved: nothing here supplies a business value.
 */
@Injectable()
export class DealsService {
  constructor(
    private readonly database: Database,
    private readonly identity: IdentityService,
    private readonly rules: RuleResolver,
    private readonly audit: AuditWriter,
    private readonly outbox: OutboxWriter,
  ) {}

  async list(identity: RequestIdentity, query: DealListQuery): Promise<DealListResponse> {
    const ctx = await this.identity.tenantContext(identity);
    return this.database.withTenant(ctx, async (tx) => {
      const permissions = await this.require(tx, ctx, READ);
      const all = await this.summaries(tx, ctx);
      const pattern = query.q === null ? null : containing(query.q);
      const matching = await this.summaries(tx, ctx, query.status, pattern);
      const inTab = matching.filter((row) => query.tab === "outbound" || (query.tab === "favorites" && row.favorite));
      const names = await this.names(tx, inTab);
      const eligibility: Eligibility = permissions.has(REGISTER)
        ? { allowed: true }
        : { allowed: false, reason: "role" };
      return DealListResponseSchema.parse({
        items: inTab.map((row) => summaryOf(row, names)),
        counts: { inbound: 0, outbound: all.length, favorites: all.filter((row) => row.favorite).length },
        total: inTab.length,
        track: await this.trackOf(tx, ctx),
        eligibility: { deal: eligibility, referral: eligibility },
        refreshedAt: new Date().toISOString(),
      });
    });
  }

  async get(identity: RequestIdentity, id: string): Promise<DealDetail> {
    const ctx = await this.identity.tenantContext(identity);
    return this.database.withTenant(ctx, async (tx) => {
      await this.require(tx, ctx, READ);
      return this.detail(tx, ctx, id);
    });
  }

  async register(identity: RequestIdentity, input: RegisterRequest): Promise<DealDetail> {
    const ctx = await this.identity.tenantContext(identity);
    return this.database.withTenant(ctx, async (tx) => {
      const permissions = await this.require(tx, ctx, READ);
      if (!permissions.has(REGISTER)) throw new ApiError("forbidden", "Your role cannot register deals or referrals.");
      const { id, reviewDueAt } =
        input.kind === "deal" ? await this.insertDeal(tx, ctx, input) : await this.insertReferral(tx, ctx, input);
      await tx.insert(dealActivity).values({
        organizationId: ctx.organizationId,
        ...(input.kind === "deal" ? { dealRegistrationId: id } : { referralId: id }),
        event: "submitted",
        actorKind: "partner",
        actorUserId: ctx.userId,
      });
      await this.audit.write(tx, ctx, {
        action: `${input.kind}.registered`,
        targetType: input.kind === "deal" ? "deal_registration" : "referral",
        targetId: id,
      });
      await this.outbox.write(tx, DealSubmitted, {
        dealId: id,
        kind: input.kind,
        customer: input.customer.company,
        reviewDueAt: reviewDueAt?.toISOString() ?? null,
      });
      return this.detail(tx, ctx, id);
    });
  }

  async setFavorite(identity: RequestIdentity, id: string, favorite: boolean): Promise<DealDetail> {
    const ctx = await this.identity.tenantContext(identity);
    return this.database.withTenant(ctx, async (tx) => {
      await this.require(tx, ctx, READ);
      const kind = await this.kindOf(tx, ctx, id);
      const column = kind === "deal" ? dealFavorite.dealRegistrationId : dealFavorite.referralId;
      if (favorite) {
        await tx
          .insert(dealFavorite)
          .values({
            organizationId: ctx.organizationId,
            userId: ctx.userId,
            ...(kind === "deal" ? { dealRegistrationId: id } : { referralId: id }),
          })
          .onConflictDoNothing();
      } else {
        await tx.delete(dealFavorite).where(and(eq(dealFavorite.userId, ctx.userId), eq(column, id)));
      }
      return this.detail(tx, ctx, id);
    });
  }

  /** Refuses (403) a role without `permission`; returns all of the caller's permissions. */
  private async require(tx: Tx, ctx: TenantContext, permission: string): Promise<ReadonlySet<string>> {
    const permissions = await this.identity.permissions(tx, ctx);
    if (!permissions.has(permission)) throw new ApiError("forbidden", "Your role cannot view deals and referrals.");
    return permissions;
  }

  private async insertDeal(tx: Tx, ctx: TenantContext, input: Extract<RegisterRequest, { kind: "deal" }>) {
    const now = new Date();
    const policy = await this.rules.resolve(tx, "deal_policy", ctx.organizationId, now);
    const calendar = await this.rules.resolve(tx, "business_calendar", ctx.organizationId, now);
    // Without both approved rules there is no review target: the registration waits without one (docs/PHASES.md).
    const reviewDueAt =
      policy && calendar ? businessDaysDue(now, policy.content.responseBusinessDays, calendar.content) : null;
    const [row] = await tx
      .insert(dealRegistration)
      .values({
        organizationId: ctx.organizationId,
        customerName: input.customer.company,
        customerWebsite: input.customer.website,
        customerCountry: input.customer.country,
        contactName: input.contact.name,
        contactEmail: input.contact.email,
        contactTitle: input.contact.title,
        title: input.opportunity.title,
        description: input.opportunity.description,
        seats: input.opportunity.seats,
        expectedCloseOn: input.opportunity.expectedCloseOn,
        notes: input.notes || null,
        reviewDueAt,
        reviewPolicyVersionId: reviewDueAt ? policy!.versionId : null,
        reviewCalendarVersionId: reviewDueAt ? calendar!.versionId : null,
        createdBy: ctx.userId,
      })
      .returning({ id: dealRegistration.id });
    return { id: row!.id, reviewDueAt };
  }

  private async insertReferral(tx: Tx, ctx: TenantContext, input: Extract<RegisterRequest, { kind: "referral" }>) {
    const [row] = await tx
      .insert(referral)
      .values({
        organizationId: ctx.organizationId,
        customerName: input.customer.company,
        customerWebsite: input.customer.website,
        customerCountry: input.customer.country,
        contactName: input.contact.name,
        contactEmail: input.contact.email,
        contactTitle: input.contact.title,
        notes: input.notes || null,
        createdBy: ctx.userId,
      })
      .returning({ id: referral.id });
    return { id: row!.id, reviewDueAt: null };
  }

  private async summaries(
    tx: Tx,
    ctx: TenantContext,
    status: DealStatus | null = null,
    pattern: string | null = null,
  ): Promise<SummaryRow[]> {
    const result = await tx.execute<SummaryRow>(sql`
      SELECT * FROM (${DEAL_ROWS(ctx.userId)} UNION ALL ${REFERRAL_ROWS(ctx.userId)}) rows
       WHERE rows.organization_id = ${ctx.organizationId}
         AND (${status}::text IS NULL OR rows.status = ${status})
         AND (${pattern}::text IS NULL OR rows.company ILIKE ${pattern} OR rows.title ILIKE ${pattern})
       ORDER BY rows.updated_at DESC, rows.id`);
    return result.rows;
  }

  private async detail(tx: Tx, ctx: TenantContext, id: string): Promise<DealDetail> {
    const result = await tx.execute<DealRow>(sql`
      SELECT * FROM (${DEAL_ROWS(ctx.userId)} UNION ALL ${REFERRAL_ROWS(ctx.userId)}) rows
       WHERE rows.organization_id = ${ctx.organizationId} AND rows.id = ${id}`);
    const row = result.rows[0];
    if (!row) throw noDeal();
    const activity = await activityOf(tx, row.kind, id);
    const names = await this.names(tx, [row, ...activity]);
    return DealDetailSchema.parse(detailOf(row, activity, names));
  }

  private async kindOf(tx: Tx, ctx: TenantContext, id: string): Promise<DealKind> {
    const [deal] = await tx
      .select({ id: dealRegistration.id })
      .from(dealRegistration)
      .where(and(eq(dealRegistration.id, id), eq(dealRegistration.organizationId, ctx.organizationId)));
    if (deal) return "deal";
    const [found] = await tx
      .select({ id: referral.id })
      .from(referral)
      .where(and(eq(referral.id, id), eq(referral.organizationId, ctx.organizationId)));
    if (found) return "referral";
    throw noDeal();
  }

  /** Names of the people behind rows, as far as the caller may see them (active members). */
  private async names(tx: Tx, rows: ReadonlyArray<{ created_by?: string; actor_user_id?: string | null }>) {
    const ids = [...new Set(rows.flatMap((row) => [row.created_by, row.actor_user_id]).filter((id) => !!id))];
    const profiles = await this.identity.memberProfiles(tx, ids as string[]);
    return new Map(profiles.map((profile) => [profile.id, profile.name]));
  }

  private async trackOf(tx: Tx, ctx: TenantContext) {
    const [application] = await tx
      .select({ track: partnerApplication.track })
      .from(partnerApplication)
      .where(eq(partnerApplication.organizationId, ctx.organizationId));
    return application?.track ?? null;
  }
}
