import { Injectable } from "@nestjs/common";
import {
  DealDecided,
  StaffDealDetailSchema,
  StaffDealsResponseSchema,
  type DealKind,
  type DealStatus,
  type StaffDealDetail,
  type StaffDealsResponse,
  type StaffDecision,
} from "@melp/contracts";
import { schema } from "@melp/db";
import { eq, sql } from "drizzle-orm";
import { Database, type Tx } from "../../platform/database/database.js";
import { isRuleViolation } from "../../platform/database/pg-error.js";
import { ApiError } from "../../platform/errors/api-error.js";
import { OutboxWriter } from "../../platform/outbox/outbox-writer.js";
import { AuditWriter } from "../audit/audit.public.js";
import { addDays, RuleResolver } from "../commercial-rules/commercial-rules.public.js";

const { dealActivity, dealDecision, dealProtection } = schema;

/** Statuses Melp may still decide from. */
const OPEN: readonly DealStatus[] = ["submitted", "info_requested", "in_review"];

const at = (column: string) => sql.raw(`to_json(${column}) #>> '{}'`);

/** Every registration and referral across organizations, with the matching key and current protection. */
const ALL_RECORDS = sql`
  SELECT 'deal'::text AS kind, d.id, d.organization_id, o.name AS organization_name, d.customer_name AS company,
         d.customer_website AS website, d.customer_country AS country, d.contact_name, d.contact_email,
         d.contact_title, d.customer_key,
         CASE WHEN d.status = 'accepted' AND p.ends_at <= now() THEN 'expired' ELSE d.status END AS status,
         ${at("d.review_due_at")} AS review_due_at, ${at("d.created_at")} AS created_at,
         p.state AS protection_state, ${at("p.starts_at")} AS protection_starts_at, ${at("p.ends_at")} AS protection_ends_at
    FROM deal_registration d JOIN organization o ON o.id = d.organization_id
    LEFT JOIN deal_protection p ON p.deal_registration_id = d.id
  UNION ALL
  SELECT 'referral'::text, r.id, r.organization_id, o.name, r.customer_name, r.customer_website, r.customer_country,
         r.contact_name, r.contact_email, r.contact_title, r.customer_key, r.status, NULL::text,
         ${at("r.created_at")}, NULL::text, NULL::text, NULL::text
    FROM referral r JOIN organization o ON o.id = r.organization_id`;

interface RecordRow {
  readonly kind: DealKind;
  readonly id: string;
  readonly organization_id: string;
  readonly organization_name: string;
  readonly company: string;
  readonly website: string | null;
  readonly country: string;
  readonly contact_name: string;
  readonly contact_email: string;
  readonly contact_title: string | null;
  readonly customer_key: string;
  readonly status: DealStatus;
  readonly review_due_at: string | null;
  readonly created_at: string;
  readonly protection_state: "active" | "released" | null;
  readonly protection_starts_at: string | null;
  readonly protection_ends_at: string | null;
  readonly [column: string]: unknown;
}

const iso = (value: string | null) => (value === null ? null : new Date(value).toISOString());

const summary = (row: RecordRow) => ({
  id: row.id,
  kind: row.kind,
  organizationId: row.organization_id,
  organizationName: row.organization_name,
  company: row.company,
  status: row.status,
  reviewDueAt: iso(row.review_due_at),
  createdAt: iso(row.created_at),
});

const noRecord = () => new ApiError("not_found", "There is no such deal or referral.");
const decided = () => new ApiError("conflict", "Melp has already decided this registration.");

/**
 * Melp staff review registrations (docs/STAFF_API.md): a manual CRM conflict
 * review with the other registrations and protections for the same customer
 * as evidence, then a decision with its reason. Acceptance starts protection
 * from the approved deal policy in force; with none approved it is refused,
 * never defaulted. Each decision writes its activity, an audit fact naming
 * the staff member, and a deals.decided event, in one transaction.
 */
@Injectable()
export class StaffDealsService {
  constructor(
    private readonly database: Database,
    private readonly rules: RuleResolver,
    private readonly audit: AuditWriter,
    private readonly outbox: OutboxWriter,
  ) {}

  list(status: DealStatus | null): Promise<StaffDealsResponse> {
    return this.database.withStaff(async (tx) => {
      const result = await tx.execute<RecordRow>(sql`
        SELECT * FROM (${ALL_RECORDS}) records
         WHERE ${status}::text IS NULL OR records.status = ${status}
         ORDER BY records.created_at, records.id`);
      return StaffDealsResponseSchema.parse({ items: result.rows.map(summary) });
    });
  }

  detail(id: string): Promise<StaffDealDetail> {
    return this.database.withStaff((tx) => this.detailIn(tx, id));
  }

  /** Marks the start of Melp's manual CRM conflict review. */
  startReview(id: string, actor: string): Promise<StaffDealDetail> {
    return this.database.withStaff(async (tx) => {
      const record = await this.locked(tx, id);
      if (record.status === "in_review") return this.detailIn(tx, id);
      if (!OPEN.includes(record.status)) throw decided();
      await this.setStatus(tx, record, "in_review");
      await this.addActivity(tx, record, "review_started", actor, null);
      await this.audit.writeStaff(tx, {
        organizationId: record.organization_id,
        action: `${record.kind}.review_started`,
        targetType: targetType(record.kind),
        targetId: id,
        staffActorId: actor,
      });
      return this.detailIn(tx, id);
    });
  }

  async decide(id: string, input: StaffDecision, actor: string): Promise<StaffDealDetail> {
    try {
      return await this.database.withStaff(async (tx) => {
        const record = await this.locked(tx, id);
        if (!OPEN.includes(record.status)) throw decided();
        const reason = input.decision === "accepted" ? null : input.reason;
        const protectionEndsAt =
          input.decision === "accepted" && record.kind === "deal" ? await this.protect(tx, record, actor) : null;
        await this.setStatus(tx, record, input.decision);
        await tx.insert(dealDecision).values({
          organizationId: record.organization_id,
          ...recordRef(record),
          decision: input.decision,
          reason,
          note: input.note,
          staffActorId: actor,
        });
        await this.addActivity(tx, record, activityEvent(input.decision), actor, input.note);
        await this.audit.writeStaff(tx, {
          organizationId: record.organization_id,
          action: `${record.kind}.${input.decision}`,
          targetType: targetType(record.kind),
          targetId: id,
          staffActorId: actor,
          reasonCode: reason ?? undefined,
        });
        await this.outbox.writeStaff(tx, record.organization_id, DealDecided, {
          dealId: id,
          kind: record.kind,
          customer: record.company,
          decision: input.decision,
          protectionEndsAt: protectionEndsAt?.toISOString() ?? null,
        });
        return this.detailIn(tx, id);
      });
    } catch (error) {
      if (isRuleViolation(error, "deal_protection_one_owner")) {
        throw new ApiError(
          "conflict",
          "Another partner's protection already covers this customer. Record a conflict instead.",
        );
      }
      throw error;
    }
  }

  /** Starts protection with the approved deal policy in force now; returns when it ends. */
  private async protect(tx: Tx, record: RecordRow, actor: string): Promise<Date> {
    const now = new Date();
    const policy = await this.rules.resolve(tx, "deal_policy", record.organization_id, now);
    if (!policy) {
      throw new ApiError("rule_not_found", "No approved deal policy applies to this partner yet. Approve one first.");
    }
    const endsAt = addDays(now, policy.content.protectionDays);
    await tx.insert(dealProtection).values({
      organizationId: record.organization_id,
      dealRegistrationId: record.id,
      customerKey: record.customer_key,
      startsAt: now,
      endsAt,
      extensionDays: policy.content.extensionDays,
      extensionsAllowed: policy.content.maxExtensions,
      policyVersionId: policy.versionId,
      staffActorId: actor,
    });
    return endsAt;
  }

  private async locked(tx: Tx, id: string): Promise<RecordRow> {
    // Lock the row first so two decisions on one registration queue up.
    await tx.execute(sql`SELECT id FROM deal_registration WHERE id = ${id} FOR UPDATE`);
    await tx.execute(sql`SELECT id FROM referral WHERE id = ${id} FOR UPDATE`);
    return this.record(tx, id);
  }

  private async record(tx: Tx, id: string): Promise<RecordRow> {
    const result = await tx.execute<RecordRow>(sql`SELECT * FROM (${ALL_RECORDS}) records WHERE records.id = ${id}`);
    const row = result.rows[0];
    if (!row) throw noRecord();
    return row;
  }

  private async detailIn(tx: Tx, id: string): Promise<StaffDealDetail> {
    const row = await this.record(tx, id);
    const others = await tx.execute<RecordRow>(sql`
      SELECT * FROM (${ALL_RECORDS}) records
       WHERE records.customer_key = ${row.customer_key} AND records.id <> ${id}
       ORDER BY records.created_at, records.id`);
    return StaffDealDetailSchema.parse({
      ...summary(row),
      customer: { company: row.company, website: row.website, country: row.country },
      contact: { name: row.contact_name, email: row.contact_email, title: row.contact_title },
      customerKey: row.customer_key,
      conflicts: others.rows.map((other) => ({
        id: other.id,
        kind: other.kind,
        organizationId: other.organization_id,
        organizationName: other.organization_name,
        status: other.status,
        protectionEndsAt: other.protection_state === "active" ? iso(other.protection_ends_at) : null,
      })),
      protection:
        row.protection_state === null
          ? null
          : {
              state: row.protection_state,
              startedAt: iso(row.protection_starts_at),
              endsAt: iso(row.protection_ends_at),
            },
    });
  }

  private async setStatus(tx: Tx, record: RecordRow, status: DealStatus): Promise<void> {
    const table = record.kind === "deal" ? schema.dealRegistration : schema.referral;
    await tx.update(table).set({ status, updatedAt: new Date() }).where(eq(table.id, record.id));
  }

  private async addActivity(
    tx: Tx,
    record: RecordRow,
    event: "review_started" | "accepted" | "rejected" | "conflict_found",
    actor: string,
    note: string | null,
  ): Promise<void> {
    await tx.insert(dealActivity).values({
      organizationId: record.organization_id,
      ...recordRef(record),
      event,
      actorKind: "melp",
      staffActorId: actor,
      note,
    });
  }
}

const targetType = (kind: DealKind) => (kind === "deal" ? "deal_registration" : "referral");

const recordRef = (record: RecordRow) =>
  record.kind === "deal" ? { dealRegistrationId: record.id } : { referralId: record.id };

function activityEvent(decision: StaffDecision["decision"]): "accepted" | "rejected" | "conflict_found" {
  if (decision === "conflict") return "conflict_found";
  return decision;
}
