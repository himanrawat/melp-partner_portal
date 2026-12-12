/**
 * Who is acting, and for which organization, in one database transaction.
 * The API derives it from the verified session and membership, never from
 * request input (ARCHITECTURE.md §5). Set transaction-locally, so it ends
 * with the transaction and cannot leak to the next request.
 */
export type ActorKind = "partner_member" | "melp_staff" | "partner_signup" | "partner_applicant";

export interface TenantContext {
  /** The organization whose rows this transaction may see (app.org_id). */
  readonly organizationId: string;
  /** The acting user (app.user_id). */
  readonly userId: string;
  /** What kind of actor this is (app.actor_kind). */
  readonly actorKind: ActorKind;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTOR_KINDS: readonly ActorKind[] = ["partner_member", "melp_staff", "partner_signup", "partner_applicant"];

/** Thrown for a malformed context: a programming error, never user input. */
export class InvalidTenantContextError extends Error {
  constructor(field: keyof TenantContext) {
    super(`Invalid tenant context: ${field}`);
    this.name = "InvalidTenantContextError";
  }
}

/**
 * Rejects a context that would silently widen or blank the scope, such as an
 * empty organization id (app_current_org() treats '' as "no organization").
 */
export function assertTenantContext(ctx: TenantContext): void {
  if (!UUID.test(ctx.organizationId)) throw new InvalidTenantContextError("organizationId");
  if (!UUID.test(ctx.userId)) throw new InvalidTenantContextError("userId");
  if (!ACTOR_KINDS.includes(ctx.actorKind)) throw new InvalidTenantContextError("actorKind");
}

/** Rejects a user id that is not a UUID (an empty one would read as "no user"). */
export function assertUserId(userId: string): void {
  if (!UUID.test(userId)) throw new InvalidTenantContextError("userId");
}
