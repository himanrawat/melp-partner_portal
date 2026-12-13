import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { ApiError } from "../errors/api-error.js";

/** The header Melp's admin app names the acting staff member with. */
export const STAFF_ACTOR_HEADER = "x-melp-staff-actor";

const StaffActorIdSchema = z.uuid();

/**
 * The staff member acting on a staff API write: the stable id Melp's admin
 * app sends in X-Melp-Staff-Actor. Trusted only behind StaffGuard, which has
 * already checked the shared token. It is recorded as the author or approver
 * of a decision, so the database can refuse an approval by the author.
 */
export const StaffActor = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  const value = ctx.switchToHttp().getRequest<Request>().headers[STAFF_ACTOR_HEADER];
  const parsed = StaffActorIdSchema.safeParse(value);
  if (!parsed.success) {
    throw new ApiError("validation_failed", "Name the acting staff member in the X-Melp-Staff-Actor header.", [
      { path: STAFF_ACTOR_HEADER, message: "a staff member's id (UUID)" },
    ]);
  }
  return parsed.data;
});
