import { z } from "zod";

/** Redacted audit facts; actor IDs and reason codes, never message or request bodies. */
export const AuditEventSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  actorUserId: z.uuid().nullable(),
  actorKind: z.enum(["partner", "staff_token"]),
  action: z.string(),
  targetType: z.string(),
  targetId: z.uuid(),
  reasonCode: z.string().nullable(),
  occurredAt: z.iso.datetime({ offset: true }),
});
export const AuditEventsResponseSchema = z.object({ events: z.array(AuditEventSchema) });
export type AuditEventsResponse = z.infer<typeof AuditEventsResponseSchema>;
