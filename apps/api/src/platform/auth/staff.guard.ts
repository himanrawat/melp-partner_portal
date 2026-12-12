import { createHash, timingSafeEqual } from "node:crypto";
import { type CanActivate, type ExecutionContext, Inject, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { APP_CONFIG, type AppConfig } from "../config/config.js";
import { ApiError } from "../errors/api-error.js";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Guards the Melp staff API (/staff/*) with a bearer token until staff
 * sign-in is designed (ADR 0010). Use with @Public(), which skips the
 * partner session guard. No token configured: every request is refused.
 */
@Injectable()
export class StaffGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.auth.staffApiToken;
    if (expected === null) throw new ApiError("unauthenticated", "The staff API is not enabled.");
    const header = context.switchToHttp().getRequest<Request>().headers.authorization ?? "";
    const given = header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
    // Compare fixed-length digests so the check takes the same time for any input.
    if (!given || !timingSafeEqual(digest(given), digest(expected))) {
      throw new ApiError("unauthenticated", "A valid staff token is required.");
    }
    return true;
  }
}
