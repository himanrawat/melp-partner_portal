import { Injectable } from "@nestjs/common";
import { RULE_CONTENT, type BusinessCalendarV1, type DealPolicyV1, type RuleKind } from "@melp/contracts";
import { schema } from "@melp/db";
import { eq, sql } from "drizzle-orm";
import type { Tx } from "../../platform/database/database.js";

const { partnerApplication } = schema;

/** The content type of each rule kind. */
export interface RuleContent {
  deal_policy: DealPolicyV1;
  business_calendar: BusinessCalendarV1;
}

export interface ResolvedRule<K extends RuleKind> {
  readonly versionId: string;
  readonly content: RuleContent[K];
}

/** An approved version whose stored content no longer matches its schema: never guess, fail loudly. */
export class InvalidRuleContentError extends Error {
  constructor(versionId: string) {
    super(`Approved rule version ${versionId} does not match its content schema`);
    this.name = "InvalidRuleContentError";
  }
}

/**
 * Finds the approved rule in force for an organization at a moment
 * (ARCHITECTURE.md §7.4): the partner's own rule, else its track's, else the
 * program's. Null when none is approved: callers decide whether that blocks
 * them or waits (never a default value). Works inside a partner or a staff
 * transaction: both may read approved versions.
 */
@Injectable()
export class RuleResolver {
  async resolve<K extends RuleKind>(
    tx: Tx,
    kind: K,
    organizationId: string,
    at: Date,
  ): Promise<ResolvedRule<K> | null> {
    const [application] = await tx
      .select({ track: partnerApplication.track })
      .from(partnerApplication)
      .where(eq(partnerApplication.organizationId, organizationId));
    const track = application?.track ?? null;
    const result = await tx.execute<{ id: string; schema_version: number; payload: unknown }>(sql`
      SELECT v.id, v.schema_version, v.payload
        FROM rule_version v JOIN rule_set s ON s.id = v.rule_set_id
       WHERE s.kind = ${kind} AND v.status = 'approved' AND v.effective @> ${at.toISOString()}::timestamptz
         AND ((s.scope_level = 'partner' AND s.scope_key = ${organizationId})
           OR (s.scope_level = 'track' AND s.scope_key = ${track})
           OR (s.scope_level = 'program' AND s.scope_key = 'program'))
       ORDER BY CASE s.scope_level WHEN 'partner' THEN 0 WHEN 'track' THEN 1 ELSE 2 END
       LIMIT 1`);
    const row = result.rows[0];
    if (!row) return null;
    return { versionId: row.id, content: parseContent(kind, row.id, row.schema_version, row.payload) };
  }

  /** An approved version's content by id, checked against its kind. */
  async byId<K extends RuleKind>(tx: Tx, kind: K, versionId: string): Promise<ResolvedRule<K> | null> {
    const result = await tx.execute<{ schema_version: number; payload: unknown }>(sql`
      SELECT v.schema_version, v.payload
        FROM rule_version v JOIN rule_set s ON s.id = v.rule_set_id
       WHERE v.id = ${versionId} AND s.kind = ${kind} AND v.status = 'approved'`);
    const row = result.rows[0];
    if (!row) return null;
    return { versionId, content: parseContent(kind, versionId, row.schema_version, row.payload) };
  }
}

/** Checks stored content against its kind's schema; any mismatch is a programming or data error. */
export function parseContent<K extends RuleKind>(
  kind: K,
  versionId: string,
  schemaVersion: number,
  payload: unknown,
): RuleContent[K] {
  const expected = RULE_CONTENT[kind];
  const parsed = expected.schema.safeParse(payload);
  if (schemaVersion !== expected.schemaVersion || !parsed.success) throw new InvalidRuleContentError(versionId);
  return parsed.data as RuleContent[K];
}
