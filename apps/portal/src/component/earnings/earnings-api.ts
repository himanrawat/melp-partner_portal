import {
  EarningsTotalsSchema,
  LedgerPageSchema,
  MyTermsResponseSchema,
  PayoutsResponseSchema,
  type EarningStatus,
  type EarningsTotals,
  type LedgerPage,
  type MyTermsResponse,
  type PayoutsResponse,
} from "@melp/contracts/draft";
import { apiRead } from "../../lib/api/client";
import type { ApiResult } from "../../lib/api/result";

/** What the ledger asks for: optionally one status, and the page after `cursor`. */
export type LedgerQuery = Readonly<{ status: EarningStatus | null; cursor: string | null }>;

/**
 * Every Earnings read the portal makes; Earnings is read-only. The endpoints
 * are the draft ones in @melp/contracts/draft (earnings.ts). Until backend
 * phase B-7 builds them, the page has no source and makes no read.
 */
export type EarningsApi = Readonly<{
  totals: () => Promise<ApiResult<EarningsTotals>>;
  ledger: (query: LedgerQuery) => Promise<ApiResult<LedgerPage>>;
  payouts: () => Promise<ApiResult<PayoutsResponse>>;
  terms: () => Promise<ApiResult<MyTermsResponse>>;
}>;

/** The ledger's query string; empty filters are left out. */
export function ledgerPath(query: LedgerQuery): string {
  const params = new URLSearchParams();
  if (query.status !== null) params.set("status", query.status);
  if (query.cursor !== null) params.set("cursor", query.cursor);
  const search = params.toString();
  return search === "" ? "/ledger" : `/ledger?${search}`;
}

export const earningsApi: EarningsApi = {
  totals: () => apiRead("/earnings", EarningsTotalsSchema),
  ledger: (query) => apiRead(ledgerPath(query), LedgerPageSchema),
  payouts: () => apiRead("/payouts", PayoutsResponseSchema),
  terms: () => apiRead("/my-terms", MyTermsResponseSchema),
};
