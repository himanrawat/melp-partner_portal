import {
  SupportCaseSchema,
  SupportCasesResponseSchema,
  type SupportCase,
  type SupportCaseCreate,
  type SupportCasesResponse,
} from "@melp/contracts/draft";
import { apiRead, apiSend } from "../../lib/api/client";
import type { ApiResult } from "../../lib/api/result";

/**
 * Every Support call the portal makes. The endpoints are the draft ones in
 * @melp/contracts/draft (support.ts). Until backend phase B-11 builds them,
 * the page has no source and makes no call.
 */
export type SupportApi = Readonly<{
  cases: () => Promise<ApiResult<SupportCasesResponse>>;
  create: (request: SupportCaseCreate) => Promise<ApiResult<SupportCase>>;
}>;

export const supportApi: SupportApi = {
  cases: () => apiRead("/support-cases", SupportCasesResponseSchema),
  create: (request) => apiSend("POST", "/support-cases", request, SupportCaseSchema),
};
