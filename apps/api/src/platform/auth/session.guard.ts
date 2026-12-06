import { type CanActivate, type ExecutionContext, Inject, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { fromNodeHeaders } from "better-auth/node";
import { ApiError } from "../errors/api-error.js";
import { AUTH, type Auth } from "./auth.js";
import type { IdentifiedRequest } from "./identity.js";
import { IS_PUBLIC } from "./public.decorator.js";

/**
 * Global guard: every route needs a valid Better Auth session unless marked
 * @Public(). Sets request.identity from the session (never from input).
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(AUTH) private readonly auth: Auth,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()])) return true;
    const request = context.switchToHttp().getRequest<IdentifiedRequest>();
    const session = await this.auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) throw new ApiError("unauthenticated", "Sign in to continue.");
    request.identity = {
      userId: session.user.id,
      sessionId: session.session.id,
      activeOrganizationId: session.session.activeOrganizationId ?? null,
    };
    return true;
  }
}
