import { TeamResponseSchema, type InviteRequest, type TeamResponse } from "@melp/contracts/draft";
import type { PartnerRole } from "../../components/shell/nav";
import { apiSend } from "../../lib/api/client";
import type { ApiResult } from "../../lib/api/result";

/**
 * Every team change the portal can ask for. The endpoints are the draft ones
 * in @melp/contracts/draft (team.ts); until backend phase B-3 builds them,
 * each call fails and the page restores what it showed before.
 */
export type TeamApi = Readonly<{
  invite: (request: InviteRequest) => Promise<ApiResult<TeamResponse>>;
  cancelInvitation: (id: string) => Promise<ApiResult<TeamResponse>>;
  changeRole: (memberId: string, role: PartnerRole) => Promise<ApiResult<TeamResponse>>;
}>;

export const teamApi: TeamApi = {
  invite: (request) => apiSend("POST", "/team/invitations", request, TeamResponseSchema),
  cancelInvitation: (id) => apiSend("POST", `/team/invitations/${encodeURIComponent(id)}/cancel`, {}, TeamResponseSchema),
  changeRole: (memberId, role) => apiSend("PATCH", `/team/members/${encodeURIComponent(memberId)}`, { role }, TeamResponseSchema),
};
