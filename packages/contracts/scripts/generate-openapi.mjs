import { readFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  AcceptPartnerRequestSchema,
  ApplicationAnswersSchema,
  ApplicationDraftSchema,
  OnboardingResponseSchema,
  AgreementAcceptanceSchema,
  PayoutDetailsSchema,
  StaffSetupResponseSchema,
  RejectPayoutRequestSchema,
  StaffApplicationResponseSchema,
  AuditEventsResponseSchema,
  ChangePasswordRequestSchema,
  CreatePartnerRequestSchema,
  CreatePartnerResponseSchema,
  PartnerRequestsResponseSchema,
  SignUpRequestSchema,
  ErrorResponseSchema,
  HealthResponseSchema,
  MeResponseSchema,
  MemberOrganizationSchema,
  MyOrganizationsResponseSchema,
  SetActiveOrganizationRequestSchema,
  AcceptJoinRequestSchema,
  AddMemberRequestSchema,
  AddMemberResponseSchema,
  RoleChangeRequestSchema,
  TeamResponseSchema,
  ActionsResponseSchema,
  StaffOrganizationSchema,
  StaffOrganizationsResponseSchema,
  StaffMembersResponseSchema,
  UpdateMembershipRequestSchema,
  UpdateOrganizationRequestSchema,
  DealListResponseSchema,
  DealDetailSchema,
  RegisterRequestSchema,
  FavoriteRequestSchema,
  StaffDealsResponseSchema,
  StaffDealDetailSchema,
  StaffDecisionSchema,
  RuleSetsResponseSchema,
  RuleSetViewSchema,
  RuleVersionViewSchema,
  CreateRuleSetSchema,
  DraftRuleSchema,
  ApproveRuleSchema,
  RuleDecisionSchema,
  RuleImpactSchema,
  ProposeCorrectionSchema,
  RuleCorrectionViewSchema,
  DealTabSchema,
  DealStatusSchema,
} from "../dist/index.js";

const output = fileURLToPath(new URL("../openapi/openapi.json", import.meta.url));
const sourceOutput = fileURLToPath(new URL("../src/openapi.generated.ts", import.meta.url));
const component = (schema, io = "output") => {
  const { $schema, ...jsonSchema } = z.toJSONSchema(schema, { target: "draft-2020-12", io });
  void $schema;
  return jsonSchema;
};
const json = (name) => ({ content: { "application/json": { schema: { $ref: `#/components/schemas/${name}` } } } });
const errors = {
  400: { description: "Validation failed", ...json("ErrorResponse") },
  401: { description: "No valid session", ...json("ErrorResponse") },
  403: { description: "Permission denied", ...json("ErrorResponse") },
  500: { description: "Unexpected error", ...json("ErrorResponse") },
};
const secured = [{ sessionCookie: [] }];
const staff = [{ staffToken: [] }];
const conflict = (description) => ({ description, ...json("ErrorResponse") });
const uuidParam = (name) => ({ name, in: "path", required: true, schema: { type: "string", format: "uuid" } });
const body = (name) => ({ required: true, ...json(name) });
const staffActor = {
  name: "X-Melp-Staff-Actor",
  in: "header",
  required: true,
  description: "The acting staff member's stable id, recorded as author or approver (docs/STAFF_API.md).",
  schema: { type: "string", format: "uuid" },
};
const statusQuery = { name: "status", in: "query", required: false, schema: component(DealStatusSchema) };
/** A staff write that names the acting staff member and answers with `result`. */
const staffWrite = (operationId, summary, result, { params = [], request = null, extra = {} } = {}) => ({
  post: {
    operationId,
    summary,
    security: staff,
    parameters: [...params, staffActor],
    ...(request ? { requestBody: body(request) } : {}),
    responses: {
      200: { description: summary, ...json(result) },
      400: errors[400],
      401: errors[401],
      404: { description: "Not found", ...json("ErrorResponse") },
      409: conflict("Not allowed in the current state, or by this staff member"),
      500: errors[500],
      ...extra,
    },
  },
});

const document = {
  openapi: "3.1.0",
  info: {
    title: "Melp Partner Portal API",
    version: "0.1.0",
    description:
      "Project-owned Phase 0 HTTP operations. Better Auth owns /api/auth/*; its email/password routes are not generated from @melp/contracts and are documented by ADR 0008. This contract does not claim to describe them.",
  },
  paths: {
    "/health/live": {
      get: {
        operationId: "healthLive",
        summary: "Process liveness",
        responses: { 200: { description: "Process is live", ...json("HealthResponse") } },
      },
    },
    "/health/ready": {
      get: {
        operationId: "healthReady",
        summary: "Database and shutdown readiness",
        responses: {
          200: { description: "Ready", ...json("HealthResponse") },
          503: { description: "Unavailable", ...json("HealthResponse") },
        },
      },
    },
    "/me": {
      get: {
        operationId: "getMe",
        summary: "Current user and active organization",
        security: secured,
        responses: { 200: { description: "Current user", ...json("MeResponse") }, 401: errors[401], 500: errors[500] },
      },
    },
    "/me/organizations": {
      get: {
        operationId: "getMyOrganizations",
        summary: "Active memberships for the current user",
        security: secured,
        responses: {
          200: { description: "Organizations", ...json("MyOrganizationsResponse") },
          401: errors[401],
          500: errors[500],
        },
      },
    },
    "/me/active-organization": {
      put: {
        operationId: "setActiveOrganization",
        summary: "Switch to an active membership",
        security: secured,
        requestBody: { required: true, ...json("SetActiveOrganizationRequest") },
        responses: {
          200: { description: "Selected organization", ...json("MemberOrganization") },
          400: errors[400],
          401: errors[401],
          403: errors[403],
          404: { description: "Organization is not an active membership", ...json("ErrorResponse") },
          500: errors[500],
        },
      },
    },
    "/sign-up": {
      post: {
        operationId: "signUp",
        summary: "Self sign-up: creates a pending account and organization and starts a session (ADR 0010)",
        requestBody: { required: true, ...json("SignUpRequest") },
        responses: {
          200: { description: "Signed up and signed in; the session cookie is set" },
          400: errors[400],
          409: conflict(
            "The email has an account (conflict), or its company domain belongs to an organization (company_has_account)",
          ),
          500: errors[500],
        },
      },
    },
    "/me/password": {
      post: {
        operationId: "changePassword",
        summary: "Replace the current password; clears the temporary-password flag",
        security: secured,
        requestBody: { required: true, ...json("ChangePasswordRequest") },
        responses: { 204: { description: "Password changed" }, 400: errors[400], 401: errors[401], 500: errors[500] },
      },
    },
    "/onboarding": {
      get: {
        operationId: "getOnboarding",
        summary:
          "The organization's partner application and onboarding progress (its admin, pending or approved; or an active member)",
        security: secured,
        responses: {
          200: { description: "Onboarding progress", ...json("OnboardingResponse") },
          401: errors[401],
          403: errors[403],
          500: errors[500],
        },
      },
    },
    "/onboarding/application": {
      put: {
        operationId: "saveApplicationDraft",
        summary: "Save partner application progress (the organization's admin)",
        security: secured,
        requestBody: { required: true, ...json("ApplicationDraft") },
        responses: {
          200: { description: "Saved", ...json("OnboardingResponse") },
          400: errors[400],
          401: errors[401],
          403: errors[403],
          409: conflict("The application was already submitted"),
          500: errors[500],
        },
      },
    },
    "/onboarding/application/submit": {
      post: {
        operationId: "submitApplication",
        summary:
          "Submit the partner application: approved at once if Melp already accepted the partner (the organization's admin)",
        security: secured,
        requestBody: { required: true, ...json("ApplicationAnswers") },
        responses: {
          200: { description: "Submitted", ...json("OnboardingResponse") },
          400: errors[400],
          401: errors[401],
          403: errors[403],
          409: conflict("The application was already submitted"),
          500: errors[500],
        },
      },
    },
    "/onboarding/agreement": {
      post: {
        operationId: "acceptAgreement",
        summary: "Accept the partner agreement, once Melp approved the application (the organization's admin)",
        security: secured,
        requestBody: { required: true, ...json("AgreementAcceptance") },
        responses: {
          200: { description: "Accepted", ...json("OnboardingResponse") },
          400: errors[400],
          401: errors[401],
          403: errors[403],
          409: conflict("Not approved yet, already accepted, or the agreement version changed"),
          500: errors[500],
        },
      },
    },
    "/onboarding/payout": {
      put: {
        operationId: "sendPayoutDetails",
        summary: "Send or replace payout details for Melp to verify (admins and finance members, after the agreement)",
        security: secured,
        requestBody: { required: true, ...json("PayoutDetails") },
        responses: {
          200: { description: "Sent; numbers come back masked", ...json("OnboardingResponse") },
          400: errors[400],
          401: errors[401],
          403: errors[403],
          409: conflict("The agreement is not accepted yet"),
          500: errors[500],
        },
      },
    },
    "/onboarding/payout/later": {
      post: {
        operationId: "deferPayoutDetails",
        summary: "Add later: finish onboarding without payout details (the organization's admin)",
        security: secured,
        responses: {
          200: { description: "Put off", ...json("OnboardingResponse") },
          401: errors[401],
          403: errors[403],
          409: conflict("The agreement is not accepted yet, or details were already sent"),
          500: errors[500],
        },
      },
    },
    "/staff/organizations/{organizationId}/setup": {
      get: {
        operationId: "getPartnerSetup",
        summary: "The accepted agreement and payout details in full (Melp staff)",
        security: staff,
        parameters: [uuidParam("organizationId")],
        responses: {
          200: { description: "Agreement and payout details", ...json("StaffSetupResponse") },
          401: errors[401],
          404: conflict("No such organization"),
          500: errors[500],
        },
      },
    },
    "/staff/organizations/{organizationId}/payout/verify": {
      post: {
        operationId: "verifyPayoutDetails",
        summary: "Verify sent payout details (Melp staff)",
        security: staff,
        parameters: [uuidParam("organizationId")],
        responses: {
          204: { description: "Verified" },
          401: errors[401],
          404: conflict("No payout details to decide on"),
          500: errors[500],
        },
      },
    },
    "/staff/organizations/{organizationId}/payout/reject": {
      post: {
        operationId: "rejectPayoutDetails",
        summary: "Reject sent payout details with a reason the partner sees (Melp staff)",
        security: staff,
        parameters: [uuidParam("organizationId")],
        requestBody: { required: true, ...json("RejectPayoutRequest") },
        responses: {
          204: { description: "Rejected" },
          400: errors[400],
          401: errors[401],
          404: conflict("No payout details to decide on"),
          500: errors[500],
        },
      },
    },
    "/staff/organizations/{organizationId}/application": {
      get: {
        operationId: "getPartnerApplication",
        summary: "An organization's partner application (Melp staff)",
        security: staff,
        parameters: [
          { name: "organizationId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
        ],
        responses: {
          200: { description: "The application", ...json("StaffApplicationResponse") },
          401: errors[401],
          404: conflict("No application for this organization"),
          500: errors[500],
        },
      },
    },
    "/staff/partner-requests": {
      get: {
        operationId: "listPartnerRequests",
        summary: "People waiting for Melp to accept their partner request (Melp staff)",
        security: staff,
        responses: {
          200: { description: "Oldest first", ...json("PartnerRequestsResponse") },
          401: errors[401],
          500: errors[500],
        },
      },
    },
    "/staff/partner-requests/{userId}/accept": {
      post: {
        operationId: "acceptPartnerRequest",
        summary: "Accept a partner request (Melp staff)",
        security: staff,
        parameters: [{ name: "userId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        requestBody: { required: true, ...json("AcceptPartnerRequest") },
        responses: {
          204: { description: "Accepted" },
          400: errors[400],
          401: errors[401],
          404: conflict("No pending request for this person"),
          500: errors[500],
        },
      },
    },
    "/staff/partner-requests/{userId}/decline": {
      post: {
        operationId: "declinePartnerRequest",
        summary: "Decline a partner request and close the account (Melp staff)",
        security: staff,
        parameters: [{ name: "userId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        responses: {
          204: { description: "Declined" },
          401: errors[401],
          404: conflict("No pending request for this person"),
          500: errors[500],
        },
      },
    },
    "/staff/organizations": {
      get: {
        operationId: "listOrganizations",
        summary: "Every partner organization with member counts and application status (Melp staff)",
        security: staff,
        responses: {
          200: { description: "Newest first", ...json("StaffOrganizationsResponse") },
          401: errors[401],
          500: errors[500],
        },
      },
    },
    "/staff/organizations/{organizationId}/members": {
      get: {
        operationId: "listOrganizationMembers",
        summary: "Everyone with a membership in an organization, pending and removed included (Melp staff)",
        security: staff,
        parameters: [uuidParam("organizationId")],
        responses: {
          200: { description: "Oldest first", ...json("StaffMembersResponse") },
          401: errors[401],
          404: conflict("No such organization"),
          500: errors[500],
        },
      },
    },
    "/staff/organizations/{organizationId}": {
      patch: {
        operationId: "updateOrganization",
        summary: "Allow or stop more members, or change the subdomain (Melp staff)",
        security: staff,
        parameters: [uuidParam("organizationId")],
        requestBody: { required: true, ...json("UpdateOrganizationRequest") },
        responses: {
          200: { description: "The organization", ...json("StaffOrganization") },
          400: errors[400],
          401: errors[401],
          404: conflict("No such organization"),
          409: conflict("The subdomain belongs to another organization"),
          500: errors[500],
        },
      },
    },
    "/staff/organizations/{organizationId}/members/{userId}": {
      patch: {
        operationId: "updateMembership",
        summary: "Change a member's role, admin included (Melp staff)",
        security: staff,
        parameters: [uuidParam("organizationId"), uuidParam("userId")],
        requestBody: { required: true, ...json("UpdateMembershipRequest") },
        responses: {
          204: { description: "Changed" },
          400: errors[400],
          401: errors[401],
          404: conflict("No active membership"),
          500: errors[500],
        },
      },
    },
    "/actions": {
      get: {
        operationId: "getActions",
        summary: "The active organization's Action Center for the signed-in member",
        security: secured,
        responses: {
          200: { description: "The Action Center", ...json("ActionsResponse") },
          401: errors[401],
          403: errors[403],
          500: errors[500],
        },
      },
    },
    "/deals": {
      get: {
        operationId: "listDeals",
        summary: "The active organization's deals and referrals",
        security: secured,
        parameters: [
          { name: "tab", in: "query", required: false, schema: component(DealTabSchema) },
          statusQuery,
          { name: "q", in: "query", required: false, schema: { type: "string", minLength: 1, maxLength: 200 } },
        ],
        responses: {
          200: { description: "The list", ...json("DealListResponse") },
          400: errors[400],
          401: errors[401],
          403: errors[403],
          500: errors[500],
        },
      },
      post: {
        operationId: "registerDeal",
        summary: "Register a deal or a referral",
        security: secured,
        requestBody: body("RegisterRequest"),
        responses: {
          201: { description: "Registered", ...json("DealDetail") },
          400: errors[400],
          401: errors[401],
          403: errors[403],
          500: errors[500],
        },
      },
    },
    "/deals/{id}": {
      get: {
        operationId: "getDeal",
        summary: "One deal or referral, with its review, protection and activity",
        security: secured,
        parameters: [uuidParam("id")],
        responses: {
          200: { description: "The deal or referral", ...json("DealDetail") },
          400: errors[400],
          401: errors[401],
          403: errors[403],
          404: { description: "Not found in the active organization", ...json("ErrorResponse") },
          500: errors[500],
        },
      },
    },
    "/deals/{id}/favorite": {
      put: {
        operationId: "setDealFavorite",
        summary: "Mark or unmark a deal or referral as the signed-in member's favorite",
        security: secured,
        parameters: [uuidParam("id")],
        requestBody: body("FavoriteRequest"),
        responses: {
          200: { description: "The deal or referral", ...json("DealDetail") },
          400: errors[400],
          401: errors[401],
          403: errors[403],
          404: { description: "Not found in the active organization", ...json("ErrorResponse") },
          500: errors[500],
        },
      },
    },
    "/staff/deals": {
      get: {
        operationId: "staffListDeals",
        summary: "Every organization's deals and referrals, optionally by status",
        security: staff,
        parameters: [statusQuery],
        responses: {
          200: { description: "Deals and referrals", ...json("StaffDealsResponse") },
          400: errors[400],
          401: errors[401],
          500: errors[500],
        },
      },
    },
    "/staff/deals/{id}": {
      get: {
        operationId: "staffGetDeal",
        summary: "A registration with the other records for the same customer (manual CRM conflict review)",
        security: staff,
        parameters: [uuidParam("id")],
        responses: {
          200: { description: "The registration", ...json("StaffDealDetail") },
          400: errors[400],
          401: errors[401],
          404: { description: "Not found", ...json("ErrorResponse") },
          500: errors[500],
        },
      },
    },
    "/staff/deals/{id}/review": staffWrite(
      "staffStartDealReview",
      "Start Melp's manual CRM conflict review",
      "StaffDealDetail",
      {
        params: [uuidParam("id")],
      },
    ),
    "/staff/deals/{id}/decision": staffWrite(
      "staffDecideDeal",
      "Accept, reject or record a conflict, with a reason",
      "StaffDealDetail",
      {
        params: [uuidParam("id")],
        request: "StaffDecision",
        extra: { 422: { description: "No approved deal policy applies", ...json("ErrorResponse") } },
      },
    ),
    "/staff/rules": {
      get: {
        operationId: "staffListRules",
        summary: "Every rule set with its versions",
        security: staff,
        responses: {
          200: { description: "Rule sets", ...json("RuleSetsResponse") },
          401: errors[401],
          500: errors[500],
        },
      },
    },
    "/staff/rules/sets": staffWrite("staffCreateRuleSet", "Create a rule set for a kind and scope", "RuleSetView", {
      request: "CreateRuleSet",
    }),
    "/staff/rules/sets/{setId}/versions": staffWrite(
      "staffDraftRule",
      "Start a draft rule version",
      "RuleVersionView",
      {
        params: [uuidParam("setId")],
        request: "DraftRule",
      },
    ),
    "/staff/rules/versions/{versionId}": {
      patch: {
        ...staffWrite("staffEditDraftRule", "Edit a draft rule version", "RuleVersionView", {
          params: [uuidParam("versionId")],
          request: "DraftRule",
        }).post,
      },
    },
    "/staff/rules/versions/{versionId}/submit": staffWrite(
      "staffSubmitRule",
      "Submit a draft for approval",
      "RuleVersionView",
      {
        params: [uuidParam("versionId")],
      },
    ),
    "/staff/rules/versions/{versionId}/impact": {
      get: {
        operationId: "staffRuleImpact",
        summary: "What approving a version would change",
        security: staff,
        parameters: [uuidParam("versionId")],
        responses: {
          200: { description: "The impact preview", ...json("RuleImpact") },
          400: errors[400],
          401: errors[401],
          404: { description: "Not found", ...json("ErrorResponse") },
          500: errors[500],
        },
      },
    },
    "/staff/rules/versions/{versionId}/approve": staffWrite(
      "staffApproveRule",
      "Approve a version (never by its author)",
      "RuleVersionView",
      {
        params: [uuidParam("versionId")],
        request: "ApproveRule",
      },
    ),
    "/staff/rules/versions/{versionId}/reject": staffWrite(
      "staffRejectRule",
      "Reject a submitted version",
      "RuleVersionView",
      {
        params: [uuidParam("versionId")],
        request: "RuleDecision",
      },
    ),
    "/staff/rules/versions/{versionId}/withdraw": staffWrite(
      "staffWithdrawRule",
      "Withdraw an approved version before it starts",
      "RuleVersionView",
      {
        params: [uuidParam("versionId")],
        request: "RuleDecision",
      },
    ),
    "/staff/rules/corrections": staffWrite(
      "staffProposeCorrection",
      "Propose re-applying an approved deal policy to a protection",
      "RuleCorrectionView",
      {
        request: "ProposeCorrection",
        extra: { 422: { description: "Not an approved deal policy", ...json("ErrorResponse") } },
      },
    ),
    "/staff/rules/corrections/{correctionId}/apply": staffWrite(
      "staffApplyCorrection",
      "Apply a correction (never by its proposer)",
      "RuleCorrectionView",
      {
        params: [uuidParam("correctionId")],
      },
    ),
    "/staff/rules/corrections/{correctionId}/reject": staffWrite(
      "staffRejectCorrection",
      "Reject a proposed correction",
      "RuleCorrectionView",
      {
        params: [uuidParam("correctionId")],
      },
    ),
    "/team": {
      get: {
        operationId: "getTeam",
        summary: "The active organization's members; join requests for its admin",
        security: secured,
        responses: {
          200: { description: "The team", ...json("TeamResponse") },
          401: errors[401],
          403: errors[403],
          500: errors[500],
        },
      },
    },
    "/team/members": {
      post: {
        operationId: "addMember",
        summary: "Add a basic user with a temporary password (partner admin)",
        security: secured,
        requestBody: { required: true, ...json("AddMemberRequest") },
        responses: {
          200: { description: "Added; the temporary password is returned once", ...json("AddMemberResponse") },
          400: errors[400],
          401: errors[401],
          403: errors[403],
          409: conflict(
            "Members are not allowed, the email has an account, or it is not from the organization's domain",
          ),
          500: errors[500],
        },
      },
    },
    "/team/members/{membershipId}": {
      patch: {
        operationId: "changeMemberRole",
        summary: "Change a basic member's role (partner admin)",
        security: secured,
        parameters: [uuidParam("membershipId")],
        requestBody: { required: true, ...json("RoleChangeRequest") },
        responses: {
          200: { description: "The team", ...json("TeamResponse") },
          400: errors[400],
          401: errors[401],
          403: errors[403],
          404: conflict("No such basic member"),
          500: errors[500],
        },
      },
    },
    "/team/join-requests/{membershipId}/accept": {
      post: {
        operationId: "acceptJoinRequest",
        summary: "Accept someone from the company's domain (partner admin)",
        security: secured,
        parameters: [uuidParam("membershipId")],
        requestBody: { required: true, ...json("AcceptJoinRequest") },
        responses: {
          200: { description: "The team", ...json("TeamResponse") },
          400: errors[400],
          401: errors[401],
          403: errors[403],
          404: conflict("No such join request"),
          409: conflict("Members are not allowed"),
          500: errors[500],
        },
      },
    },
    "/team/join-requests/{membershipId}/decline": {
      post: {
        operationId: "declineJoinRequest",
        summary: "Decline a join request and close that account (partner admin)",
        security: secured,
        parameters: [uuidParam("membershipId")],
        responses: {
          200: { description: "The team", ...json("TeamResponse") },
          401: errors[401],
          403: errors[403],
          404: conflict("No such join request"),
          500: errors[500],
        },
      },
    },
    "/staff/partners": {
      post: {
        operationId: "createPartner",
        summary: "Create an approved partner with a temporary password (Melp staff)",
        security: staff,
        requestBody: { required: true, ...json("CreatePartnerRequest") },
        responses: {
          200: { description: "Created; the temporary password is returned once", ...json("CreatePartnerResponse") },
          400: errors[400],
          401: errors[401],
          409: conflict("The email has an account, or its company domain belongs to an organization"),
          500: errors[500],
        },
      },
    },
    "/audit-events": {
      get: {
        operationId: "listAuditEvents",
        summary: "Latest redacted events for the active partner organization (partner admin only)",
        security: secured,
        responses: {
          200: { description: "Up to 50 events, newest first", ...json("AuditEventsResponse") },
          401: errors[401],
          403: errors[403],
          500: errors[500],
        },
      },
    },
  },
  components: {
    securitySchemes: {
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "better-auth.session_token",
        description: "Better Auth session cookie; name may be configured by the auth library.",
      },
      staffToken: {
        type: "http",
        scheme: "bearer",
        description: "Melp staff API token (MELP_STAFF_API_TOKEN) until staff sign-in is designed (ADR 0010).",
      },
    },
    schemas: {
      AcceptPartnerRequest: component(AcceptPartnerRequestSchema, "input"),
      ApplicationAnswers: component(ApplicationAnswersSchema, "input"),
      ApplicationDraft: component(ApplicationDraftSchema, "input"),
      AuditEventsResponse: component(AuditEventsResponseSchema),
      OnboardingResponse: component(OnboardingResponseSchema),
      AgreementAcceptance: component(AgreementAcceptanceSchema, "input"),
      PayoutDetails: component(PayoutDetailsSchema, "input"),
      StaffSetupResponse: component(StaffSetupResponseSchema),
      RejectPayoutRequest: component(RejectPayoutRequestSchema, "input"),
      StaffApplicationResponse: component(StaffApplicationResponseSchema),
      ChangePasswordRequest: component(ChangePasswordRequestSchema, "input"),
      CreatePartnerRequest: component(CreatePartnerRequestSchema, "input"),
      CreatePartnerResponse: component(CreatePartnerResponseSchema),
      PartnerRequestsResponse: component(PartnerRequestsResponseSchema),
      SignUpRequest: component(SignUpRequestSchema, "input"),
      ErrorResponse: component(ErrorResponseSchema),
      HealthResponse: component(HealthResponseSchema),
      MeResponse: component(MeResponseSchema),
      MemberOrganization: component(MemberOrganizationSchema),
      MyOrganizationsResponse: component(MyOrganizationsResponseSchema),
      SetActiveOrganizationRequest: component(SetActiveOrganizationRequestSchema, "input"),
      AcceptJoinRequest: component(AcceptJoinRequestSchema, "input"),
      AddMemberRequest: component(AddMemberRequestSchema, "input"),
      AddMemberResponse: component(AddMemberResponseSchema),
      RoleChangeRequest: component(RoleChangeRequestSchema, "input"),
      TeamResponse: component(TeamResponseSchema),
      ActionsResponse: component(ActionsResponseSchema),
      StaffOrganization: component(StaffOrganizationSchema),
      StaffOrganizationsResponse: component(StaffOrganizationsResponseSchema),
      StaffMembersResponse: component(StaffMembersResponseSchema),
      UpdateMembershipRequest: component(UpdateMembershipRequestSchema, "input"),
      UpdateOrganizationRequest: component(UpdateOrganizationRequestSchema, "input"),
      DealListResponse: component(DealListResponseSchema),
      DealDetail: component(DealDetailSchema),
      RegisterRequest: component(RegisterRequestSchema, "input"),
      FavoriteRequest: component(FavoriteRequestSchema, "input"),
      StaffDealsResponse: component(StaffDealsResponseSchema),
      StaffDealDetail: component(StaffDealDetailSchema),
      StaffDecision: component(StaffDecisionSchema, "input"),
      RuleSetsResponse: component(RuleSetsResponseSchema),
      RuleSetView: component(RuleSetViewSchema),
      RuleVersionView: component(RuleVersionViewSchema),
      CreateRuleSet: component(CreateRuleSetSchema, "input"),
      DraftRule: component(DraftRuleSchema, "input"),
      ApproveRule: component(ApproveRuleSchema, "input"),
      RuleDecision: component(RuleDecisionSchema, "input"),
      RuleImpact: component(RuleImpactSchema),
      ProposeCorrection: component(ProposeCorrectionSchema, "input"),
      RuleCorrectionView: component(RuleCorrectionViewSchema),
    },
  },
};

const generated = `${JSON.stringify(document, null, 2)}\n`;
const generatedSource = `/** Generated by scripts/generate-openapi.mjs; do not edit by hand. */\nexport const OPENAPI_DOCUMENT = ${JSON.stringify(document, null, 2)} as const;\n`;
if (process.argv.includes("--check")) {
  const committed = await readFile(output, "utf8").catch(() => "");
  const committedSource = await readFile(sourceOutput, "utf8").catch(() => "");
  if (committed !== generated || committedSource !== generatedSource) {
    process.stderr.write(
      "OpenAPI contract drift: run pnpm --filter @melp/contracts openapi:generate and commit the result.\n",
    );
    process.exitCode = 1;
  }
} else {
  await mkdir(fileURLToPath(new URL("../openapi/", import.meta.url)), { recursive: true });
  await writeFile(output, generated);
  await writeFile(sourceOutput, generatedSource);
}
