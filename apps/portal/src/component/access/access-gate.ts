import type { MeResponse } from "@melp/contracts";

/**
 * Where a signed-in person may go (ADR 0010). The API enforces the same rule
 * on every organization-scoped request; this only picks the screen.
 *  - closed: Melp declined the partner request
 *  - change-password: still on the temporary password Melp issued
 *  - onboarding: the organization's admin has not sent the partner
 *    application yet (ADR 0011), pending or already accepted
 *  - waiting: the request is with Melp
 *  - ready: the workspace
 */
export type AccessGate = "ready" | "change-password" | "onboarding" | "waiting" | "closed";

export type GateUser = Readonly<
  Pick<MeResponse["user"], "approvalStatus" | "mustChangePassword" | "onboardingRequired">
>;

export function accessGate(user: GateUser): AccessGate {
  if (user.approvalStatus === "rejected") return "closed";
  if (user.mustChangePassword) return "change-password";
  if (user.onboardingRequired) return "onboarding";
  if (user.approvalStatus === "pending") return "waiting";
  return "ready";
}
