import {
  AddMemberResponseSchema,
  TeamResponseSchema,
  type AddMemberRequest,
  type AddMemberResponse,
  type BasicRole,
  type TeamResponse,
} from "@melp/contracts";
import { apiSend } from "../../lib/api/client";
import type { ApiResult } from "../../lib/api/result";

/** Every team change the portal can ask for (ADR 0012). Each returns the API's result; the page keeps what it showed unless it is ok. */
export type TeamApi = Readonly<{
  addMember: (request: AddMemberRequest) => Promise<ApiResult<AddMemberResponse>>;
  changeRole: (memberId: string, role: BasicRole) => Promise<ApiResult<TeamResponse>>;
  acceptJoin: (requestId: string, role: BasicRole) => Promise<ApiResult<TeamResponse>>;
  declineJoin: (requestId: string) => Promise<ApiResult<TeamResponse>>;
}>;

const id = (value: string) => encodeURIComponent(value);

export const teamApi: TeamApi = {
  addMember: (request) => apiSend("POST", "/team/members", request, AddMemberResponseSchema),
  changeRole: (memberId, role) => apiSend("PATCH", `/team/members/${id(memberId)}`, { role }, TeamResponseSchema),
  acceptJoin: (requestId, role) =>
    apiSend("POST", `/team/join-requests/${id(requestId)}/accept`, { role }, TeamResponseSchema),
  declineJoin: (requestId) => apiSend("POST", `/team/join-requests/${id(requestId)}/decline`, {}, TeamResponseSchema),
};
