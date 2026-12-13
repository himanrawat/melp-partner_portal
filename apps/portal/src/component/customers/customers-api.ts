import {
  CustomerDetailSchema,
  CustomerListResponseSchema,
  type CustomerDetail,
  type CustomerListResponse,
  type CustomerStatus,
} from "@melp/contracts/draft";
import { apiRead } from "../../lib/api/client";
import type { ApiResult } from "../../lib/api/result";

/** What the list asks for: optionally narrowed by status and search. */
export type CustomerQuery = Readonly<{ status: CustomerStatus | null; q: string }>;

/**
 * Every customers read the portal makes; Customers is read-only. The
 * endpoints are the draft ones in @melp/contracts/draft (customers.ts);
 * until backend phase B-5 builds them, each read fails and the page shows no
 * customer data.
 */
export type CustomersApi = Readonly<{
  list: (query: CustomerQuery) => Promise<ApiResult<CustomerListResponse>>;
  get: (id: string) => Promise<ApiResult<CustomerDetail>>;
}>;

/** The list's query string; empty filters are left out. */
export function listPath(query: CustomerQuery): string {
  const params = new URLSearchParams();
  if (query.status !== null) params.set("status", query.status);
  const q = query.q.trim();
  if (q !== "") params.set("q", q);
  const search = params.toString();
  return search === "" ? "/customers" : `/customers?${search}`;
}

export const customersApi: CustomersApi = {
  list: (query) => apiRead(listPath(query), CustomerListResponseSchema),
  get: (id) => apiRead(`/customers/${encodeURIComponent(id)}`, CustomerDetailSchema),
};
