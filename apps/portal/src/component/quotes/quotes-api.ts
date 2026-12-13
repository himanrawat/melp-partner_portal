import {
  QuoteDetailSchema,
  QuoteListResponseSchema,
  type QuoteDetail,
  type QuoteListResponse,
  type QuoteReplyRequest,
  type QuoteRequest,
  type QuoteStatus,
} from "@melp/contracts/draft";
import { apiRead, apiSend } from "../../lib/api/client";
import type { ApiResult } from "../../lib/api/result";

/** What the list asks for: optionally narrowed by status and search. */
export type QuoteQuery = Readonly<{ status: QuoteStatus | null; q: string }>;

/**
 * Every quotes call the portal makes. The endpoints are the draft ones in
 * @melp/contracts/draft (quotes.ts); until backend phase B-6 builds them, each
 * call fails and the page keeps what it showed and what was typed.
 */
export type QuotesApi = Readonly<{
  list: (query: QuoteQuery) => Promise<ApiResult<QuoteListResponse>>;
  get: (id: string) => Promise<ApiResult<QuoteDetail>>;
  request: (request: QuoteRequest) => Promise<ApiResult<QuoteDetail>>;
  reply: (id: string, request: QuoteReplyRequest) => Promise<ApiResult<QuoteDetail>>;
  withdraw: (id: string) => Promise<ApiResult<QuoteDetail>>;
  retryDocument: (id: string) => Promise<ApiResult<QuoteDetail>>;
}>;

/** The list's query string; empty filters are left out. */
export function listPath(query: QuoteQuery): string {
  const params = new URLSearchParams();
  if (query.status !== null) params.set("status", query.status);
  const q = query.q.trim();
  if (q !== "") params.set("q", q);
  const search = params.toString();
  return search === "" ? "/quotes" : `/quotes?${search}`;
}

const quotePath = (id: string) => `/quotes/${encodeURIComponent(id)}`;

export const quotesApi: QuotesApi = {
  list: (query) => apiRead(listPath(query), QuoteListResponseSchema),
  get: (id) => apiRead(quotePath(id), QuoteDetailSchema),
  request: (request) => apiSend("POST", "/quotes", request, QuoteDetailSchema),
  reply: (id, request) => apiSend("POST", `${quotePath(id)}/activity`, request, QuoteDetailSchema),
  withdraw: (id) => apiSend("POST", `${quotePath(id)}/withdraw`, {}, QuoteDetailSchema),
  retryDocument: (id) => apiSend("POST", `${quotePath(id)}/document`, {}, QuoteDetailSchema),
};
