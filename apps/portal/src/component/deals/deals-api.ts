import {
  DealDetailSchema,
  DealListResponseSchema,
  type AddInfoRequest,
  type DealDetail,
  type DealListResponse,
  type DealStatus,
  type DealTab,
  type RegisterRequest,
} from "@melp/contracts/draft";
import { apiRead, apiSend } from "../../lib/api/client";
import type { ApiResult } from "../../lib/api/result";

/** What the list asks for: one tab, optionally narrowed by status and search. */
export type DealQuery = Readonly<{ tab: DealTab; status: DealStatus | null; q: string }>;

/**
 * Every deals call the portal makes. The endpoints are the draft ones in
 * @melp/contracts/draft (deals.ts); until backend phase B-4 builds them, each
 * call fails and the page keeps what it showed and what was typed.
 */
export type DealsApi = Readonly<{
  list: (query: DealQuery) => Promise<ApiResult<DealListResponse>>;
  get: (id: string) => Promise<ApiResult<DealDetail>>;
  register: (request: RegisterRequest) => Promise<ApiResult<DealDetail>>;
  addInfo: (id: string, request: AddInfoRequest) => Promise<ApiResult<DealDetail>>;
  requestExtension: (id: string) => Promise<ApiResult<DealDetail>>;
  setFavorite: (id: string, favorite: boolean) => Promise<ApiResult<DealDetail>>;
  createWorkspace: (id: string) => Promise<ApiResult<DealDetail>>;
}>;

/** The list's query string; empty filters are left out. */
export function listPath(query: DealQuery): string {
  const params = new URLSearchParams({ tab: query.tab });
  if (query.status !== null) params.set("status", query.status);
  const q = query.q.trim();
  if (q !== "") params.set("q", q);
  return `/deals?${params.toString()}`;
}

const dealPath = (id: string) => `/deals/${encodeURIComponent(id)}`;

export const dealsApi: DealsApi = {
  list: (query) => apiRead(listPath(query), DealListResponseSchema),
  get: (id) => apiRead(dealPath(id), DealDetailSchema),
  register: (request) => apiSend("POST", "/deals", request, DealDetailSchema),
  addInfo: (id, request) => apiSend("POST", `${dealPath(id)}/activity`, request, DealDetailSchema),
  requestExtension: (id) => apiSend("POST", `${dealPath(id)}/extension`, {}, DealDetailSchema),
  setFavorite: (id, favorite) => apiSend("PUT", `${dealPath(id)}/favorite`, { favorite }, DealDetailSchema),
  createWorkspace: (id) => apiSend("POST", `${dealPath(id)}/workspace`, {}, DealDetailSchema),
};
