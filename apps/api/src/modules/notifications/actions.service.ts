import { Injectable } from "@nestjs/common";
import { ActionsResponseSchema, type ActionsResponse } from "@melp/contracts";
import { sql } from "drizzle-orm";
import type { RequestIdentity } from "../../platform/auth/identity.js";
import { Database } from "../../platform/database/database.js";
import { IdentityService } from "../identity/identity.public.js";

interface ItemRow {
  readonly id: string;
  readonly type: string;
  readonly kind: string;
  readonly owner: unknown;
  readonly params: unknown;
  readonly due_at: string | null;
  readonly created_at: string;
  readonly [column: string]: unknown;
}

const iso = (value: string | null) => (value === null ? null : new Date(value).toISOString());

/**
 * The Action Center for the signed-in member of the active organization:
 * the open items the notifications consumers wrote from outbox events
 * (docs/PHASES.md B-4), soonest due first. An item past its expiry is left out.
 */
@Injectable()
export class ActionsService {
  constructor(
    private readonly identity: IdentityService,
    private readonly database: Database,
  ) {}

  async list(identity: RequestIdentity): Promise<ActionsResponse> {
    // Refuses (403) anyone who is not an active member of the organization they act for.
    const ctx = await this.identity.tenantContext(identity);
    const rows = await this.database.withTenant(ctx, async (tx) => {
      const result = await tx.execute<ItemRow>(sql`
        SELECT id, type, kind, owner, params, to_json(due_at) #>> '{}' AS due_at,
               to_json(created_at) #>> '{}' AS created_at
          FROM action_item
         WHERE organization_id = ${ctx.organizationId} AND resolved_at IS NULL
           AND (expires_at IS NULL OR expires_at > now())
         ORDER BY due_at NULLS LAST, created_at, id`);
      return result.rows;
    });
    return ActionsResponseSchema.parse({
      items: rows.map((row) => ({
        id: row.id,
        type: row.type,
        // The module is the type's first part: "deals.awaiting_decision" belongs to deals.
        module: row.type.split(".")[0],
        kind: row.kind,
        owner: row.owner,
        params: row.params,
        dueAt: iso(row.due_at),
        createdAt: iso(row.created_at),
      })),
      refreshedAt: new Date().toISOString(),
    });
  }
}
