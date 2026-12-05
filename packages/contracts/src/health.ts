import { z } from "zod";

export const HealthResponseSchema = z.object({
  status: z.enum(["ok", "unavailable"]),
  checks: z.record(z.string(), z.enum(["ok", "unavailable"])),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
