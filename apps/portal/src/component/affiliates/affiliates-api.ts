import {
  AffiliateLinkSchema,
  AffiliateLinksResponseSchema,
  type AffiliateLink,
  type AffiliateLinkCreate,
  type AffiliateLinksResponse,
} from "@melp/contracts/draft";
import { apiRead, apiSend } from "../../lib/api/client";
import type { ApiResult } from "../../lib/api/result";

/**
 * Every Affiliate links call the portal makes. The endpoints are the draft
 * ones in @melp/contracts/draft (affiliates.ts). Until backend phase B-10
 * builds them, the page has no source and makes no call.
 */
export type AffiliatesApi = Readonly<{
  links: () => Promise<ApiResult<AffiliateLinksResponse>>;
  create: (request: AffiliateLinkCreate) => Promise<ApiResult<AffiliateLink>>;
}>;

export const affiliatesApi: AffiliatesApi = {
  links: () => apiRead("/affiliate-links", AffiliateLinksResponseSchema),
  create: (request) => apiSend("POST", "/affiliate-links", request, AffiliateLinkSchema),
};
