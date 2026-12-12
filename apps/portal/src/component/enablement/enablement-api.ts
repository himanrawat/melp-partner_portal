import {
  CertificationsResponseSchema,
  CourseContentSchema,
  CourseListResponseSchema,
  CourseSummarySchema,
  type CertificationsResponse,
  type CourseContent,
  type CourseListResponse,
  type CourseSummary,
} from "@melp/contracts/draft";
import { apiRead, apiSend } from "../../lib/api/client";
import type { ApiResult } from "../../lib/api/result";

/**
 * Every Enablement call the portal makes. The endpoints are the draft ones in
 * @melp/contracts/draft (enablement.ts). Until backend phase B-8 builds them,
 * the page has no source and makes no call.
 */
export type EnablementApi = Readonly<{
  courses: () => Promise<ApiResult<CourseListResponse>>;
  content: (courseId: string) => Promise<ApiResult<CourseContent>>;
  complete: (courseId: string) => Promise<ApiResult<CourseSummary>>;
  certifications: () => Promise<ApiResult<CertificationsResponse>>;
}>;

export const enablementApi: EnablementApi = {
  courses: () => apiRead("/courses", CourseListResponseSchema),
  content: (id) => apiRead(`/courses/${encodeURIComponent(id)}`, CourseContentSchema),
  complete: (id) => apiSend("POST", `/courses/${encodeURIComponent(id)}/complete`, {}, CourseSummarySchema),
  certifications: () => apiRead("/certifications", CertificationsResponseSchema),
};
