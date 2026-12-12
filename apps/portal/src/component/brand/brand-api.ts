import {
  BrandAssetsResponseSchema,
  BrandRequestListResponseSchema,
  BrandRequestSchema,
  type BrandAssetsResponse,
  type BrandRequest,
  type BrandRequestCreate,
  type BrandRequestListResponse,
} from "@melp/contracts/draft";
import { apiRead, apiSend } from "../../lib/api/client";
import type { ApiResult } from "../../lib/api/result";

/**
 * Every Marketing kit call the portal makes. The endpoints are the draft ones
 * in @melp/contracts/draft (brand.ts). Until backend phase B-9 builds them,
 * the page has no source and makes no call.
 */
export type BrandApi = Readonly<{
  assets: () => Promise<ApiResult<BrandAssetsResponse>>;
  requests: () => Promise<ApiResult<BrandRequestListResponse>>;
  submit: (request: BrandRequestCreate) => Promise<ApiResult<BrandRequest>>;
}>;

export const brandApi: BrandApi = {
  assets: () => apiRead("/brand-assets", BrandAssetsResponseSchema),
  requests: () => apiRead("/brand-requests", BrandRequestListResponseSchema),
  submit: (request) => apiSend("POST", "/brand-requests", request, BrandRequestSchema),
};
