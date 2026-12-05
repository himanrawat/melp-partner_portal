import { type PipeTransform } from "@nestjs/common";
import type { z } from "zod";
import { ApiError } from "../errors/api-error.js";

/**
 * Validates a request part against a schema from @melp/contracts.
 * Usage: @Body(new ZodValidationPipe(RegisterDealRequestSchema)) body: RegisterDealRequest
 */
export class ZodValidationPipe<S extends z.ZodType> implements PipeTransform<unknown, z.infer<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.infer<S> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw new ApiError(
      "validation_failed",
      "The request is not valid.",
      result.error.issues.map((issue) => ({
        path: issue.path.map(String).join("."),
        message: issue.message,
      })),
    );
  }
}
