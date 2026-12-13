import { Injectable } from "@nestjs/common";
import {
  CommercialRuleApproved,
  RULE_CONTENT,
  RuleCorrectionViewSchema,
  RuleImpactSchema,
  RuleSetViewSchema,
  RuleVersionViewSchema,
  type ApproveRule,
  type CreateRuleSet,
  type ProposeCorrection,
  type RuleCorrectionView,
  type RuleImpact,
  type RuleKind,
  type RuleScopeLevel,
  type RuleSetsResponse,
  type RuleSetView,
  type RuleVersionView,
} from "@melp/contracts";
import { schema } from "@melp/db";
import { eq, sql } from "drizzle-orm";
import { Database, type Tx } from "../../platform/database/database.js";
import { isRuleViolation } from "../../platform/database/pg-error.js";
import { ApiError } from "../../platform/errors/api-error.js";
import { OutboxWriter } from "../../platform/outbox/outbox-writer.js";
import { AuditWriter } from "../audit/audit.public.js";
import { addDays } from "./business-days.js";
import { RuleResolver } from "./rule-resolver.js";

const { organization, ruleApproval, ruleCorrection, ruleSet } = schema;

/** The columns of a version as the staff API shows them; timestamps as ISO 8601 text. */
const VERSION_COLUMNS = sql`v.id, v.rule_set_id, v.version, v.status, v.schema_version, v.payload, v.created_by,
  v.approved_by, to_json(v.approved_at) #>> '{}' AS approved_at,
  to_json(lower(v.effective)) #>> '{}' AS effective_from, to_json(upper(v.effective)) #>> '{}' AS effective_to`;

interface VersionRow {
  readonly id: string;
  readonly rule_set_id: string;
  readonly version: number;
  readonly status: string;
  readonly schema_version: number;
  readonly payload: unknown;
  readonly created_by: string;
  readonly approved_by: string | null;
  readonly approved_at: string | null;
  readonly effective_from: string | null;
  readonly effective_to: string | null;
  readonly [column: string]: unknown;
}

interface SetRow {
  readonly id: string;
  readonly kind: RuleKind;
  readonly scopeLevel: RuleScopeLevel;
  readonly scopeKey: string;
}

const iso = (value: string | null) => (value === null ? null : new Date(value).toISOString());

const toView = (row: VersionRow): RuleVersionView =>
  RuleVersionViewSchema.parse({
    id: row.id,
    ruleSetId: row.rule_set_id,
    version: row.version,
    status: row.status,
    schemaVersion: row.schema_version,
    payload: row.payload,
    createdBy: row.created_by,
    approvedBy: row.approved_by,
    approvedAt: iso(row.approved_at),
    effectiveFrom: iso(row.effective_from),
    effectiveTo: iso(row.effective_to),
  });

const noVersion = () => new ApiError("not_found", "There is no such rule version.");
const wrongState = (message: string) => new ApiError("conflict", message);

/** The organization a rule set's events and audit facts belong to: a partner rule's own, else none. */
const organizationOf = (set: SetRow) => (set.scopeLevel === "partner" ? set.scopeKey : null);

/**
 * The commercial-rules lifecycle for Melp staff (ADR 0002, ARCHITECTURE.md §7):
 * drafts, submission, an impact preview, approval by a second person, future
 * effective dates without overlap, withdrawal before the start, and audited
 * corrections of a deal's locked terms. The database enforces the same rules
 * (rule_version_guard, approver_is_not_author, no_overlapping_approved_versions,
 * rule_correction_second_person); this service gives clear errors first and
 * writes the audit facts and events in the same transaction.
 */
@Injectable()
export class RulesService {
  constructor(
    private readonly database: Database,
    private readonly audit: AuditWriter,
    private readonly outbox: OutboxWriter,
    private readonly resolver: RuleResolver,
  ) {}

  list(): Promise<RuleSetsResponse> {
    return this.database.withStaff(async (tx) => {
      const sets = await tx.select().from(ruleSet).orderBy(ruleSet.kind, ruleSet.scopeLevel, ruleSet.scopeKey);
      const versions = await tx.execute<VersionRow>(
        sql`SELECT ${VERSION_COLUMNS} FROM rule_version v ORDER BY v.rule_set_id, v.version`,
      );
      return {
        sets: sets.map((set) =>
          RuleSetViewSchema.parse({
            ...set,
            versions: versions.rows.filter((v) => v.rule_set_id === set.id).map(toView),
          }),
        ),
      };
    });
  }

  async createSet(input: CreateRuleSet, actor: string): Promise<RuleSetView> {
    return this.database.withStaff(async (tx) => {
      if (input.scopeLevel === "partner") {
        const [org] = await tx
          .select({ id: organization.id })
          .from(organization)
          .where(eq(organization.id, input.scopeKey));
        if (!org) throw new ApiError("not_found", "There is no such organization.");
      }
      const [created] = await tx.insert(ruleSet).values(input).onConflictDoNothing().returning({ id: ruleSet.id });
      if (!created) throw wrongState("A rule set for this kind and scope already exists.");
      await this.audit.writeStaff(tx, {
        organizationId: input.scopeLevel === "partner" ? input.scopeKey : null,
        action: "rule_set.created",
        targetType: "rule_set",
        targetId: created.id,
        staffActorId: actor,
      });
      return RuleSetViewSchema.parse({ ...input, id: created.id, versions: [] });
    });
  }

  async createDraft(setId: string, payload: unknown, actor: string): Promise<RuleVersionView> {
    return this.database.withStaff(async (tx) => {
      const set = await this.setById(tx, setId);
      const content = this.checkedContent(set.kind, payload);
      const result = await tx.execute<{ id: string }>(sql`
        INSERT INTO rule_version (rule_set_id, version, status, schema_version, payload, created_by)
        SELECT ${set.id}, coalesce(max(version), 0) + 1, 'draft', ${RULE_CONTENT[set.kind].schemaVersion},
               ${JSON.stringify(content)}::jsonb, ${actor}
          FROM rule_version WHERE rule_set_id = ${set.id}
        RETURNING id`);
      const id = result.rows[0]!.id;
      await this.auditVersion(tx, set, id, "rule_version.drafted", actor);
      return this.versionView(tx, id);
    });
  }

  async editDraft(versionId: string, payload: unknown, actor: string): Promise<RuleVersionView> {
    return this.database.withStaff(async (tx) => {
      const { set, version } = await this.lockedVersion(tx, versionId);
      if (version.status !== "draft") throw wrongState("Only a draft can be edited. Start a new draft instead.");
      const content = this.checkedContent(set.kind, payload);
      await tx.execute(
        sql`UPDATE rule_version SET payload = ${JSON.stringify(content)}::jsonb WHERE id = ${versionId}`,
      );
      await this.auditVersion(tx, set, versionId, "rule_version.edited", actor);
      return this.versionView(tx, versionId);
    });
  }

  async submit(versionId: string, actor: string): Promise<RuleVersionView> {
    return this.database.withStaff(async (tx) => {
      const { set, version } = await this.lockedVersion(tx, versionId);
      if (version.status !== "draft") throw wrongState("Only a draft can be submitted for approval.");
      await tx.execute(sql`UPDATE rule_version SET status = 'in_review' WHERE id = ${versionId}`);
      await this.auditVersion(tx, set, versionId, "rule_version.submitted", actor);
      return this.versionView(tx, versionId);
    });
  }

  /**
   * Approval by a second person (never the author). The new version runs from
   * its start until the next approved version of the same set begins, and the
   * version in force at its start now ends there (supersession, §7.2).
   */
  async approve(versionId: string, input: ApproveRule, actor: string): Promise<RuleVersionView> {
    if (input.effectiveFrom !== null && new Date(input.effectiveFrom).getTime() <= Date.now()) {
      throw new ApiError("validation_failed", "A rule cannot start in the past.", [
        { path: "effectiveFrom", message: "a future moment, or null for now" },
      ]);
    }
    try {
      return await this.database.withStaff(async (tx) => {
        const { set, version } = await this.lockedVersion(tx, versionId);
        if (version.status !== "in_review") throw wrongState("Only a version submitted for approval can be approved.");
        if (version.created_by === actor) throw wrongState("The author cannot approve their own rule version.");
        // Serialize approvals of one rule set: the period arithmetic below reads its other versions.
        await tx.execute(sql`SELECT id FROM rule_version WHERE rule_set_id = ${set.id} FOR UPDATE`);
        await tx.execute(sql`
          UPDATE rule_version
             SET status = 'approved', approved_by = ${actor},
                 effective = CASE WHEN ${input.effectiveFrom}::timestamptz IS NULL THEN NULL
                                  ELSE tstzrange(${input.effectiveFrom}::timestamptz, NULL, '[)') END
           WHERE id = ${versionId}`);
        await this.fitIntoPeriods(tx, set.id, versionId);
        await tx.insert(ruleApproval).values({
          ruleVersionId: versionId,
          approverId: actor,
          decision: "approved",
          reasonCode: input.reasonCode,
        });
        await this.auditVersion(tx, set, versionId, "rule_version.approved", actor, input.reasonCode);
        const view = await this.versionView(tx, versionId);
        await this.outbox.writeStaff(tx, organizationOf(set), CommercialRuleApproved, {
          ruleVersionId: versionId,
          kind: set.kind,
          scopeLevel: set.scopeLevel,
          scopeKey: set.scopeKey,
          effectiveFrom: view.effectiveFrom!,
        });
        return view;
      });
    } catch (error) {
      if (isRuleViolation(error, "approver_is_not_author")) {
        throw wrongState("The author cannot approve their own rule version.");
      }
      if (isRuleViolation(error, "no_overlapping_approved_versions") || isRuleViolation(error, "no_backdating")) {
        throw wrongState("Another approved version already starts at that moment. Choose another start.");
      }
      throw error;
    }
  }

  async reject(versionId: string, reasonCode: string, actor: string): Promise<RuleVersionView> {
    return this.database.withStaff(async (tx) => {
      const { set, version } = await this.lockedVersion(tx, versionId);
      if (version.status !== "in_review") throw wrongState("Only a version submitted for approval can be rejected.");
      await tx.execute(sql`UPDATE rule_version SET status = 'rejected' WHERE id = ${versionId}`);
      await tx
        .insert(ruleApproval)
        .values({ ruleVersionId: versionId, approverId: actor, decision: "rejected", reasonCode });
      await this.auditVersion(tx, set, versionId, "rule_version.rejected", actor, reasonCode);
      return this.versionView(tx, versionId);
    });
  }

  /** Withdraws an approved version before it starts; its predecessor runs on in its place. */
  async withdraw(versionId: string, reasonCode: string, actor: string): Promise<RuleVersionView> {
    try {
      return await this.database.withStaff(async (tx) => {
        const { set, version } = await this.lockedVersion(tx, versionId);
        if (version.status !== "approved") throw wrongState("Only an approved version can be withdrawn.");
        if (new Date(version.effective_from!).getTime() <= Date.now()) {
          throw wrongState("This version has already started and cannot be withdrawn. Approve a new version instead.");
        }
        await tx.execute(sql`SELECT id FROM rule_version WHERE rule_set_id = ${set.id} FOR UPDATE`);
        await tx.execute(sql`UPDATE rule_version SET status = 'withdrawn' WHERE id = ${versionId}`);
        // The version that ended where this one started now ends where this one ended.
        await tx.execute(sql`
          UPDATE rule_version p
             SET effective = tstzrange(lower(p.effective), upper(w.effective), '[)')
            FROM rule_version w
           WHERE w.id = ${versionId} AND p.rule_set_id = w.rule_set_id AND p.status = 'approved'
             AND upper(p.effective) = lower(w.effective)`);
        await tx
          .insert(ruleApproval)
          .values({ ruleVersionId: versionId, approverId: actor, decision: "withdrawn", reasonCode });
        await this.auditVersion(tx, set, versionId, "rule_version.withdrawn", actor, reasonCode);
        return this.versionView(tx, versionId);
      });
    } catch (error) {
      if (isRuleViolation(error)) throw wrongState("This version has already started and cannot be withdrawn.");
      throw error;
    }
  }

  /** What approving a version would change, for the approver to read first. */
  impact(versionId: string): Promise<RuleImpact> {
    return this.database.withStaff(async (tx) => {
      const { set, version } = await this.lockedVersion(tx, versionId, false);
      const current = await tx.execute<VersionRow>(sql`
        SELECT ${VERSION_COLUMNS} FROM rule_version v
         WHERE v.rule_set_id = ${set.id} AND v.status = 'approved' AND v.effective @> now()`);
      const currentRow = current.rows[0] ?? null;
      const affected = await tx.execute<{
        organizations: number;
        open_registrations: number;
        active_protections: number;
      }>(sql`
        WITH scope AS (
          SELECT a.organization_id FROM partner_application a
           WHERE a.status = 'approved'
             AND (${set.scopeLevel} = 'program'
               OR (${set.scopeLevel} = 'track' AND a.track = ${set.scopeKey})
               OR (${set.scopeLevel} = 'partner' AND a.organization_id::text = ${set.scopeKey})))
        SELECT (SELECT count(*)::int FROM scope) AS organizations,
               (SELECT count(*)::int FROM deal_registration d JOIN scope USING (organization_id)
                 WHERE d.status IN ('submitted', 'info_requested', 'in_review')) AS open_registrations,
               (SELECT count(*)::int FROM deal_protection p JOIN scope USING (organization_id)
                 WHERE p.state = 'active' AND p.ends_at > now()) AS active_protections`);
      const counts = affected.rows[0]!;
      return RuleImpactSchema.parse({
        versionId,
        current: currentRow ? toView(currentRow) : null,
        changes: fieldChanges(currentRow?.payload ?? null, version.payload),
        affected: {
          organizations: counts.organizations,
          openRegistrations: counts.open_registrations,
          activeProtections: counts.active_protections,
        },
      });
    });
  }

  async proposeCorrection(input: ProposeCorrection, actor: string): Promise<RuleCorrectionView> {
    return this.database.withStaff(async (tx) => {
      const protection = await this.protectionOf(tx, input.dealId);
      const terms = await this.correctedTerms(tx, protection, input.ruleVersionId);
      const [created] = await tx
        .insert(ruleCorrection)
        .values({
          organizationId: protection.organization_id,
          targetType: "deal_protection",
          targetId: protection.id,
          ruleVersionId: input.ruleVersionId,
          reasonCode: input.reasonCode,
          proposedBy: actor,
        })
        .returning({ id: ruleCorrection.id });
      await this.audit.writeStaff(tx, {
        organizationId: protection.organization_id,
        action: "rule_correction.proposed",
        targetType: "deal_protection",
        targetId: protection.id,
        staffActorId: actor,
        reasonCode: input.reasonCode,
      });
      return RuleCorrectionViewSchema.parse({
        id: created!.id,
        dealId: input.dealId,
        ruleVersionId: input.ruleVersionId,
        reasonCode: input.reasonCode,
        status: "proposed",
        proposedBy: actor,
        decidedBy: null,
        ...terms,
      });
    });
  }

  /** Applies a proposed correction: a different staff member, and the terms before and after are kept. */
  async decideCorrection(correctionId: string, apply: boolean, actor: string): Promise<RuleCorrectionView> {
    try {
      return await this.database.withStaff(async (tx) => {
        const [correction] = await tx
          .select()
          .from(ruleCorrection)
          .where(eq(ruleCorrection.id, correctionId))
          .for("update");
        if (!correction) throw new ApiError("not_found", "There is no such correction.");
        if (correction.status !== "proposed") throw wrongState("This correction was already decided.");
        if (correction.proposedBy === actor) throw wrongState("The person who proposed a correction cannot decide it.");
        const protection = await this.protectionById(tx, correction.targetId);
        const terms = await this.correctedTerms(tx, protection, correction.ruleVersionId);
        if (apply) {
          await tx.execute(sql`
            UPDATE deal_protection
               SET ends_at = ${terms.after.endsAt}::timestamptz, extension_days = ${terms.after.extensionDays},
                   extensions_allowed = ${terms.after.extensionsAllowed}, policy_version_id = ${terms.after.policyVersionId},
                   updated_at = now()
             WHERE id = ${protection.id}`);
        }
        await tx.execute(sql`
          UPDATE rule_correction
             SET status = ${apply ? "applied" : "rejected"}, decided_by = ${actor}, decided_at = now(),
                 before = ${apply ? JSON.stringify(terms.before) : null}::jsonb,
                 after = ${apply ? JSON.stringify(terms.after) : null}::jsonb
           WHERE id = ${correctionId}`);
        await this.audit.writeStaff(tx, {
          organizationId: protection.organization_id,
          action: apply ? "rule_correction.applied" : "rule_correction.rejected",
          targetType: "deal_protection",
          targetId: protection.id,
          staffActorId: actor,
          reasonCode: correction.reasonCode,
        });
        return RuleCorrectionViewSchema.parse({
          id: correction.id,
          dealId: protection.deal_registration_id,
          ruleVersionId: correction.ruleVersionId,
          reasonCode: correction.reasonCode,
          status: apply ? "applied" : "rejected",
          proposedBy: correction.proposedBy,
          decidedBy: actor,
          ...terms,
        });
      });
    } catch (error) {
      if (isRuleViolation(error, "rule_correction_second_person")) {
        throw wrongState("The person who proposed a correction cannot decide it.");
      }
      if (isRuleViolation(error, "deal_protection_one_owner")) {
        throw wrongState("The corrected period would overlap another partner's protection for this customer.");
      }
      throw error;
    }
  }

  /**
   * After approval: end the version in force at the new start there, and end
   * the new version where the next approved one starts (or leave it open).
   */
  private async fitIntoPeriods(tx: Tx, setId: string, versionId: string): Promise<void> {
    await tx.execute(sql`
      UPDATE rule_version p
         SET effective = tstzrange(lower(p.effective), lower(n.effective), '[)')
        FROM rule_version n
       WHERE n.id = ${versionId} AND p.rule_set_id = ${setId} AND p.id <> n.id AND p.status = 'approved'
         AND p.effective @> lower(n.effective) AND lower(p.effective) < lower(n.effective)`);
    await tx.execute(sql`
      UPDATE rule_version n
         SET effective = tstzrange(lower(n.effective), next.starts, '[)')
        FROM (SELECT min(lower(effective)) AS starts FROM rule_version
               WHERE rule_set_id = ${setId} AND id <> ${versionId} AND status = 'approved'
                 AND lower(effective) > (SELECT lower(effective) FROM rule_version WHERE id = ${versionId})) next
       WHERE n.id = ${versionId} AND next.starts IS NOT NULL`);
  }

  private async setById(tx: Tx, setId: string): Promise<SetRow> {
    const [set] = await tx.select().from(ruleSet).where(eq(ruleSet.id, setId));
    if (!set) throw new ApiError("not_found", "There is no such rule set.");
    return set as SetRow;
  }

  private async lockedVersion(tx: Tx, versionId: string, lock = true): Promise<{ set: SetRow; version: VersionRow }> {
    const result = await tx.execute<VersionRow>(sql`
      SELECT ${VERSION_COLUMNS} FROM rule_version v WHERE v.id = ${versionId} ${lock ? sql`FOR UPDATE` : sql``}`);
    const version = result.rows[0];
    if (!version) throw noVersion();
    return { set: await this.setById(tx, version.rule_set_id), version };
  }

  private async versionView(tx: Tx, versionId: string): Promise<RuleVersionView> {
    const result = await tx.execute<VersionRow>(
      sql`SELECT ${VERSION_COLUMNS} FROM rule_version v WHERE v.id = ${versionId}`,
    );
    return toView(result.rows[0]!);
  }

  private checkedContent(kind: RuleKind, payload: unknown): unknown {
    const parsed = RULE_CONTENT[kind].schema.safeParse(payload);
    if (!parsed.success) {
      throw new ApiError(
        "validation_failed",
        "The rule's content does not match its kind.",
        parsed.error.issues.map((issue) => ({
          path: ["payload", ...issue.path.map(String)].join("."),
          message: issue.message,
        })),
      );
    }
    return parsed.data;
  }

  private auditVersion(tx: Tx, set: SetRow, versionId: string, action: string, actor: string, reasonCode?: string) {
    return this.audit.writeStaff(tx, {
      organizationId: organizationOf(set),
      action,
      targetType: "rule_version",
      targetId: versionId,
      staffActorId: actor,
      reasonCode,
    });
  }

  private async protectionOf(tx: Tx, dealId: string): Promise<ProtectionRow> {
    const result = await tx.execute<ProtectionRow>(sql`${PROTECTION_SELECT} WHERE p.deal_registration_id = ${dealId}`);
    const row = result.rows[0];
    if (!row) throw new ApiError("not_found", "This deal has no protection to correct.");
    return row;
  }

  private async protectionById(tx: Tx, id: string): Promise<ProtectionRow> {
    const result = await tx.execute<ProtectionRow>(sql`${PROTECTION_SELECT} WHERE p.id = ${id}`);
    return result.rows[0]!;
  }

  /** The protection's terms now, and under the given approved deal policy (counted from the same start). */
  private async correctedTerms(tx: Tx, protection: ProtectionRow, ruleVersionId: string) {
    const policy = await this.resolver.byId(tx, "deal_policy", ruleVersionId);
    if (!policy) throw new ApiError("rule_not_found", "Use an approved deal policy version.");
    if (policy.content.maxExtensions < protection.extensions_used) {
      throw wrongState("That policy allows fewer extensions than this deal has already used.");
    }
    const startedAt = new Date(protection.starts_at);
    const extended = protection.extensions_used * policy.content.extensionDays;
    return {
      before: {
        endsAt: new Date(protection.ends_at).toISOString(),
        extensionDays: protection.extension_days,
        extensionsAllowed: protection.extensions_allowed,
        policyVersionId: protection.policy_version_id,
      },
      after: {
        endsAt: addDays(startedAt, policy.content.protectionDays + extended).toISOString(),
        extensionDays: policy.content.extensionDays,
        extensionsAllowed: policy.content.maxExtensions,
        policyVersionId: ruleVersionId,
      },
    };
  }
}

interface ProtectionRow {
  readonly id: string;
  readonly organization_id: string;
  readonly deal_registration_id: string;
  readonly starts_at: string;
  readonly ends_at: string;
  readonly extension_days: number;
  readonly extensions_allowed: number;
  readonly extensions_used: number;
  readonly policy_version_id: string;
  readonly [column: string]: unknown;
}

const PROTECTION_SELECT = sql`
  SELECT p.id, p.organization_id, p.deal_registration_id, to_json(p.starts_at) #>> '{}' AS starts_at,
         to_json(p.ends_at) #>> '{}' AS ends_at, p.extension_days, p.extensions_allowed, p.extensions_used,
         p.policy_version_id
    FROM deal_protection p`;

/** Top-level fields whose values differ between two rule contents. */
function fieldChanges(before: unknown, after: unknown): { field: string; before: unknown; after: unknown }[] {
  const asRecord = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const a = asRecord(before);
  const b = asRecord(after);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .sort((x, y) => x.localeCompare(y))
    .filter((field) => JSON.stringify(a[field]) !== JSON.stringify(b[field]))
    .map((field) => ({ field, before: a[field] ?? null, after: b[field] ?? null }));
}
