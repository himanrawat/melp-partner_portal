import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";

/** Who is calling, established by SessionGuard from the verified session. */
export interface RequestIdentity {
  readonly userId: string;
  readonly sessionId: string;
  /** The organization the session acts for, or null until one is chosen. Not yet checked against memberships. */
  readonly activeOrganizationId: string | null;
  /**
   * The organization subdomain the request came from (ADR 0012), when
   * subdomains are configured: it wins over the session's choice. Not yet
   * checked against memberships: it only picks among the person's own.
   */
  readonly workspaceSlug: string | null;
}

export type IdentifiedRequest = Request & { identity?: RequestIdentity };

/** Injects the RequestIdentity into a handler parameter. SessionGuard guarantees it is set. */
export const Identity = createParamDecorator((_data: unknown, ctx: ExecutionContext): RequestIdentity => {
  const identity = ctx.switchToHttp().getRequest<IdentifiedRequest>().identity;
  if (!identity) throw new Error("Identity used on a route without SessionGuard");
  return identity;
});
