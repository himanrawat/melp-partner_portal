import { MemberOrganizationSchema, type MemberOrganization } from "@melp/contracts";
import { apiSend } from "./api/client";
import type { ApiResult } from "./api/result";

/** What the UI does after trying to switch the active partner account. */
export type SwitchOutcome =
  | { kind: "switched"; organization: MemberOrganization }
  | { kind: "no-longer-member" }
  | { kind: "session-ended" }
  | { kind: "failed" };

/** Pure mapping, unit-tested: 404 means the membership is gone (API: not_found). */
export function toSwitchOutcome(result: ApiResult<MemberOrganization>): SwitchOutcome {
  switch (result.kind) {
    case "ok":
      return { kind: "switched", organization: result.data };
    case "unauthenticated":
      return { kind: "session-ended" };
    case "failed":
      return result.status === 404 ? { kind: "no-longer-member" } : { kind: "failed" };
    case "unavailable":
      return { kind: "failed" };
  }
}

/** PUT /me/active-organization from the browser. */
export async function switchAccount(organizationId: string): Promise<SwitchOutcome> {
  return toSwitchOutcome(await apiSend("PUT", "/me/active-organization", { organizationId }, MemberOrganizationSchema));
}
