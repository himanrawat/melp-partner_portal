import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type {
  AcceptPartnerRequest,
  ChangePasswordRequest,
  CreatePartnerRequest,
  CreatePartnerResponse,
  PartnerRequestsResponse,
  MemberOrganization,
  SignUpRequest,
  StaffApplicationResponse,
  StaffMembersResponse,
  StaffOrganization,
  StaffSetupResponse,
  StaffOrganizationsResponse,
  UpdateMembershipRequest,
  UpdateOrganizationRequest,
} from "@melp/contracts";
import { ApplicationAnswersSchema } from "@melp/contracts";
import { schema } from "@melp/db";
import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { Applications } from "../applications/applications.public.js";
import { AuditWriter } from "../audit/audit.public.js";
import { AuthAccounts } from "../../platform/auth/auth-accounts.js";
import type { RequestIdentity } from "../../platform/auth/identity.js";
import { newTemporaryPassword } from "../../platform/auth/temporary-password.js";
import { Database, type Tx } from "../../platform/database/database.js";
import { ApiError } from "../../platform/errors/api-error.js";
import { companyDomainOf } from "./email-domain.js";
import { isUniqueViolation } from "./unique-violation.js";

const { organization, organizationMembership } = schema;
type PartnerRole = MemberOrganization["role"];
const DOMAIN_UNIQUE = "organization_email_domain_unique";
const SLUG_UNIQUE = "organization_slug_unique";
const ADMIN_ROLE: PartnerRole = "partner_admin";
/** The columns of a staff view of an organization (StaffOrganization, plus when it was created). */
const STAFF_ORGANIZATION_COLUMNS = {
  id: organization.id,
  name: organization.name,
  slug: organization.slug,
  emailDomain: organization.emailDomain,
  allowMembers: organization.allowMembers,
  createdAt: organization.createdAt,
};
/** The role a join request is created with; the admin (or Melp) chooses the real one on accepting it. */
const JOIN_REQUEST_ROLE: PartnerRole = "partner_sales";

const emailTaken = () =>
  new ApiError("conflict", "An account with this email already exists.", [
    { path: "email", message: "An account with this email already exists." },
  ]);
const companyTaken = () => new ApiError("company_has_account", "Your company already has an account. Contact Melp.");
const noRequest = () => new ApiError("not_found", "There is no pending partner request for this person.");
const noApplication = () => new ApiError("not_found", "This organization has no partner application.");
const noOrganization = () => new ApiError("not_found", "There is no such organization.");
const noMembership = () => new ApiError("not_found", "This person is not an active member of that organization.");
const slugTaken = () =>
  new ApiError("conflict", "Another organization has this subdomain.", [
    { path: "slug", message: "Another organization has this subdomain." },
  ]);
const allowMembersRequired = () =>
  new ApiError("validation_failed", "Say whether the organization may have more members.", [
    { path: "allowMembers", message: "Required when accepting a new partner." },
  ]);

/** A pending membership waiting for Melp: a new partner's admin, or someone asking to join (ADR 0012). */
type PendingRequest = Readonly<{ organizationId: string; kind: "partner" | "join" }>;
const kindOf = (role: string): PendingRequest["kind"] => (role === ADMIN_ROLE ? "partner" : "join");

type NewOrganization = Readonly<{ name: string; company: string; email: string; allowMembers: boolean }>;

/**
 * Partner access (ADR 0010, docs/PARTNER_ACCESS_PLAN.md): self sign-up,
 * temporary passwords, and Melp staff accepting, declining and creating
 * partners. One company domain is one organization; public domains are
 * never grouped.
 */
@Injectable()
export class AccessService {
  constructor(
    private readonly database: Database,
    private readonly accounts: AuthAccounts,
    private readonly applications: Applications,
    private readonly audit: AuditWriter,
  ) {}

  /**
   * Creates a pending account and signs the person in. A new company domain
   * (or a public one) gets its own pending organization; a domain whose
   * organization allows members gets a join request for its admin (ADR 0012);
   * any other taken domain is refused.
   */
  async signUp(input: SignUpRequest, headers: Headers): Promise<Response> {
    if (await this.accounts.userIdByEmail(input.email)) throw emailTaken();
    const domain = companyDomainOf(input.email);
    const existing = domain === null ? null : await this.organizationByDomain(domain);
    if (existing && !existing.allowMembers) throw companyTaken();
    const userId = await this.createUser(input, { approvalStatus: "pending", mustChangePassword: false });
    await this.withUserRollback(userId, () =>
      this.database.withSignup(userId, async (tx) => {
        if (existing) {
          await tx
            .insert(organizationMembership)
            .values({ organizationId: existing.id, userId, role: JOIN_REQUEST_ROLE, status: "pending" });
          return;
        }
        await this.insertOrganization(
          tx,
          userId,
          { name: input.name, company: input.company, email: input.email, allowMembers: false },
          ADMIN_ROLE,
          "pending",
        );
      }),
    );
    return this.accounts.signIn(input.email, input.password, headers);
  }

  /** Replaces the caller's password; clears the temporary-password flag once Better Auth accepts it. */
  async changePassword(identity: RequestIdentity, headers: Headers, input: ChangePasswordRequest): Promise<void> {
    const res = await this.accounts.changePassword(headers, input.currentPassword, input.newPassword);
    if (res.status === 401) throw new ApiError("unauthenticated", "Sign in to continue.");
    if (!res.ok) {
      throw new ApiError("validation_failed", "The current password is not correct.", [
        { path: "currentPassword", message: "The current password is not correct." },
      ]);
    }
    await this.accounts.clearTemporaryPassword(identity.userId);
  }

  async partnerRequests(): Promise<PartnerRequestsResponse> {
    const users = await this.accounts.pendingUsers();
    if (users.length === 0) return { requests: [] };
    const rows = await this.database.withStaff((tx) =>
      tx
        .select({
          userId: organizationMembership.userId,
          role: organizationMembership.role,
          organizationId: organization.id,
          organizationName: organization.name,
          emailDomain: organization.emailDomain,
        })
        .from(organizationMembership)
        .innerJoin(organization, eq(organization.id, organizationMembership.organizationId))
        .where(
          and(
            eq(organizationMembership.status, "pending"),
            inArray(
              organizationMembership.userId,
              users.map((u) => u.id),
            ),
          ),
        ),
    );
    const statuses = await this.database.withStaff((tx) =>
      this.applications.statuses(
        tx,
        rows.map((row) => row.organizationId),
      ),
    );
    const byUser = new Map(rows.map((row) => [row.userId, row]));
    const requests = users.flatMap((user) => {
      const org = byUser.get(user.id);
      if (!org) return [];
      return [
        {
          userId: user.id,
          name: user.name,
          email: user.email,
          organizationId: org.organizationId,
          organizationName: org.organizationName,
          emailDomain: org.emailDomain,
          requestedAt: user.createdAt.toISOString(),
          applicationStatus: statuses.get(org.organizationId) ?? null,
          kind: kindOf(org.role),
        },
      ];
    });
    return { requests };
  }

  /**
   * Approves the person and activates their membership with Melp's role. For
   * a new partner Melp also sets whether more members may join, and a
   * submitted application is approved with it; a join request only adds the
   * person to the organization.
   */
  async accept(userId: string, input: AcceptPartnerRequest): Promise<void> {
    const request = await this.pendingRequest(userId);
    if (request.kind === "partner" && input.allowMembers === undefined) throw allowMembersRequired();
    const role = input.role ?? (request.kind === "partner" ? ADMIN_ROLE : JOIN_REQUEST_ROLE);
    // Approval first: if the membership update then fails, the request stays pending and can be accepted again.
    await this.accounts.setApproval(userId, "approved");
    await this.database.withStaff(async (tx) => {
      await tx
        .update(organizationMembership)
        .set({ status: "active", role })
        .where(
          and(
            eq(organizationMembership.userId, userId),
            eq(organizationMembership.organizationId, request.organizationId),
          ),
        );
      await this.audit.writeStaff(tx, {
        organizationId: request.organizationId,
        action: "request.accepted",
        targetType: "user",
        targetId: userId,
      });
      if (request.kind === "join") return;
      await tx
        .update(organization)
        .set({ allowMembers: input.allowMembers })
        .where(eq(organization.id, request.organizationId));
      // A submitted application is approved with the partner; a draft is approved when it is submitted.
      await this.applications.approveSubmitted(tx, request.organizationId);
    });
  }

  /** What the partner wrote in their application, for Melp's review (ADR 0011). */
  async application(organizationId: string): Promise<StaffApplicationResponse> {
    const row = await this.database.withStaff((tx) => this.applications.find(tx, organizationId));
    if (!row) throw noApplication();
    const answers = ApplicationAnswersSchema.safeParse(row.answers);
    return {
      organizationId,
      status: row.status,
      draft: row.draft,
      answers: answers.success ? answers.data : null,
      savedAt: row.savedAt.toISOString(),
      submittedAt: row.submittedAt?.toISOString() ?? null,
      decidedAt: row.decidedAt?.toISOString() ?? null,
    };
  }

  /**
   * Closes the account: signed out everywhere and refused at sign-in. A
   * declined new partner also releases its company domain; a declined join
   * request leaves the organization as it is.
   */
  async decline(userId: string): Promise<void> {
    const request = await this.pendingRequest(userId);
    await this.accounts.setApproval(userId, "rejected");
    await this.accounts.endSessions(userId);
    await this.database.withStaff(async (tx) => {
      await tx
        .update(organizationMembership)
        .set({ status: "removed" })
        .where(
          and(
            eq(organizationMembership.userId, userId),
            eq(organizationMembership.organizationId, request.organizationId),
          ),
        );
      await this.audit.writeStaff(tx, {
        organizationId: request.organizationId,
        action: "request.declined",
        targetType: "user",
        targetId: userId,
      });
      if (request.kind === "partner")
        await tx.update(organization).set({ emailDomain: null }).where(eq(organization.id, request.organizationId));
    });
  }

  /** Melp allows or stops more members, or changes the subdomain (ADR 0012). */
  /** Every partner organization with its member counts and application status, newest first. */
  async organizations(): Promise<StaffOrganizationsResponse> {
    return this.database.withStaff(async (tx) => {
      const orgs = await tx
        .select(STAFF_ORGANIZATION_COLUMNS)
        .from(organization)
        .orderBy(desc(organization.createdAt), asc(organization.id));
      const counts = await tx
        .select({
          organizationId: organizationMembership.organizationId,
          status: organizationMembership.status,
          n: count(),
        })
        .from(organizationMembership)
        .groupBy(organizationMembership.organizationId, organizationMembership.status);
      const countOf = (id: string, status: string) =>
        counts.find((c) => c.organizationId === id && c.status === status)?.n ?? 0;
      const statuses = await this.applications.statuses(
        tx,
        orgs.map((org) => org.id),
      );
      const setup = await this.applications.setupSummaries(
        tx,
        orgs.map((org) => org.id),
      );
      return {
        organizations: orgs.map(({ createdAt, ...org }) => ({
          ...org,
          createdAt: createdAt.toISOString(),
          memberCount: countOf(org.id, "active"),
          pendingCount: countOf(org.id, "pending"),
          applicationStatus: statuses.get(org.id) ?? null,
          agreementAccepted: setup.get(org.id)?.agreementAccepted ?? false,
          payoutStatus: setup.get(org.id)?.payoutStatus ?? null,
        })),
      };
    });
  }

  /** An organization and everyone who has a membership in it, pending and removed included. */
  async members(organizationId: string): Promise<StaffMembersResponse> {
    const { org, rows } = await this.database.withStaff(async (tx) => {
      const [found] = await tx
        .select(STAFF_ORGANIZATION_COLUMNS)
        .from(organization)
        .where(eq(organization.id, organizationId));
      if (!found) throw noOrganization();
      const memberships = await tx
        .select({
          membershipId: organizationMembership.id,
          userId: organizationMembership.userId,
          role: organizationMembership.role,
          status: organizationMembership.status,
          createdAt: organizationMembership.createdAt,
        })
        .from(organizationMembership)
        .where(eq(organizationMembership.organizationId, organizationId))
        .orderBy(asc(organizationMembership.createdAt), asc(organizationMembership.id));
      return { org: found, rows: memberships };
    });
    const profiles = new Map((await this.accounts.profiles(rows.map((row) => row.userId))).map((p) => [p.id, p]));
    return {
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        emailDomain: org.emailDomain,
        allowMembers: org.allowMembers,
      },
      members: rows.flatMap((row) => {
        const profile = profiles.get(row.userId);
        if (!profile) return [];
        return [
          {
            membershipId: row.membershipId,
            userId: row.userId,
            name: profile.name,
            email: profile.email,
            role: row.role as PartnerRole,
            status: row.status as StaffMembersResponse["members"][number]["status"],
            approvalStatus: profile.approvalStatus,
            mustChangePassword: profile.mustChangePassword,
            createdAt: row.createdAt.toISOString(),
          },
        ];
      }),
    };
  }

  /** The accepted agreement and the payout details in full, for Melp to verify (ADR 0013). */
  async setup(organizationId: string): Promise<StaffSetupResponse> {
    return this.database.withStaff(async (tx) => {
      const [found] = await tx
        .select({ id: organization.id })
        .from(organization)
        .where(eq(organization.id, organizationId));
      if (!found) throw noOrganization();
      const agreement = await this.applications.agreement(tx, organizationId);
      const payout = await this.applications.payout(tx, organizationId);
      const iso = (at: Date | null) => at?.toISOString() ?? null;
      return {
        agreement: agreement
          ? {
              version: agreement.version,
              legalName: agreement.legalName,
              address: agreement.address,
              city: agreement.city,
              postalCode: agreement.postalCode,
              signerName: agreement.signerName,
              signerTitle: agreement.signerTitle,
              acceptedAt: agreement.acceptedAt.toISOString(),
            }
          : null,
        payout: payout
          ? {
              status: payout.status as NonNullable<StaffSetupResponse["payout"]>["status"],
              taxId: payout.taxId,
              holder: payout.accountHolder,
              account: payout.account,
              bankCode: payout.bankCode,
              submittedAt: iso(payout.submittedAt),
              decidedAt: iso(payout.decidedAt),
              reason: payout.reason,
            }
          : null,
      };
    });
  }

  /** Melp verifies sent payout details, or rejects them with a reason the partner sees. */
  async decidePayout(
    organizationId: string,
    decision: Readonly<{ verified: true } | { verified: false; reason: string }>,
  ): Promise<void> {
    await this.database.withStaff(async (tx) => {
      if (!(await this.applications.decidePayout(tx, organizationId, decision))) {
        throw new ApiError("not_found", "This organization has no payout details to decide on.");
      }
      await this.audit.writeStaff(tx, {
        organizationId,
        action: decision.verified ? "payout.verified" : "payout.rejected",
        targetType: "payout",
        targetId: organizationId,
      });
    });
  }

  async updateOrganization(organizationId: string, input: UpdateOrganizationRequest): Promise<StaffOrganization> {
    try {
      const [row] = await this.database.withStaff(async (tx) => {
        const updated = await tx
          .update(organization)
          .set({ allowMembers: input.allowMembers, slug: input.slug })
          .where(eq(organization.id, organizationId))
          .returning({
            id: organization.id,
            name: organization.name,
            slug: organization.slug,
            emailDomain: organization.emailDomain,
            allowMembers: organization.allowMembers,
          });
        if (updated.length > 0)
          await this.audit.writeStaff(tx, {
            organizationId,
            action: "organization.updated",
            targetType: "organization",
            targetId: organizationId,
          });
        return updated;
      });
      if (!row) throw noOrganization();
      return row;
    } catch (error) {
      if (isUniqueViolation(error, SLUG_UNIQUE)) throw slugTaken();
      throw error;
    }
  }

  /** Melp changes any active member's role, admin included. */
  async updateMembership(organizationId: string, userId: string, input: UpdateMembershipRequest): Promise<void> {
    const changed = await this.database.withStaff(async (tx) => {
      const updated = await tx
        .update(organizationMembership)
        .set({ role: input.role })
        .where(
          and(
            eq(organizationMembership.organizationId, organizationId),
            eq(organizationMembership.userId, userId),
            eq(organizationMembership.status, "active"),
          ),
        )
        .returning({ id: organizationMembership.id });
      if (updated.length > 0)
        await this.audit.writeStaff(tx, {
          organizationId,
          action: "membership.updated",
          targetType: "membership",
          targetId: updated[0]!.id,
        });
      return updated;
    });
    if (changed.length === 0) throw noMembership();
  }

  /** Flows 1 and 3: an approved partner whose first sign-in asks for a new password. */
  async createPartner(input: Required<CreatePartnerRequest>): Promise<CreatePartnerResponse> {
    if (await this.accounts.userIdByEmail(input.email)) throw emailTaken();
    const domain = companyDomainOf(input.email);
    if (domain !== null && (await this.domainTaken(domain))) throw companyTaken();
    const temporaryPassword = newTemporaryPassword();
    const userId = await this.createUser(
      { ...input, password: temporaryPassword },
      { approvalStatus: "approved", mustChangePassword: true },
    );
    const organizationId = await this.withUserRollback(userId, () =>
      this.database.withStaff(async (tx) => {
        const id = await this.insertOrganization(
          tx,
          userId,
          { name: input.name, company: input.company, email: input.email, allowMembers: input.allowMembers },
          input.role,
          "active",
        );
        await this.audit.writeStaff(tx, {
          organizationId: id,
          action: "partner.created",
          targetType: "organization",
          targetId: id,
        });
        return id;
      }),
    );
    return { userId, organizationId, temporaryPassword };
  }

  private async createUser(
    input: Readonly<{ name: string; email: string; password: string }>,
    flags: Readonly<{ approvalStatus: "pending" | "approved"; mustChangePassword: boolean }>,
  ): Promise<string> {
    try {
      return await this.accounts.createCredentialUser({ ...input, ...flags });
    } catch (error) {
      // Lost a race with another sign-up for the same email.
      if (await this.accounts.userIdByEmail(input.email)) throw emailTaken();
      throw error;
    }
  }

  /** Runs the organization step; on failure removes the just-created user, so the email can sign up again. */
  private async withUserRollback<T>(userId: string, step: () => Promise<T>): Promise<T> {
    try {
      return await step();
    } catch (error) {
      await this.accounts.deleteUser(userId);
      if (isUniqueViolation(error, DOMAIN_UNIQUE)) throw companyTaken();
      throw error;
    }
  }

  /** Inserts without reading back: a self sign-up may create rows it cannot see. */
  private async insertOrganization(
    tx: Tx,
    userId: string,
    org: NewOrganization,
    role: PartnerRole,
    status: "pending" | "active",
  ): Promise<string> {
    const organizationId = randomUUID();
    await tx.insert(organization).values({
      id: organizationId,
      name: org.company,
      emailDomain: companyDomainOf(org.email),
      allowMembers: org.allowMembers,
    });
    await tx.insert(organizationMembership).values({ organizationId, userId, role, status });
    // After the membership: a self sign-up may create only its own organization's draft.
    await this.applications.create(tx, organizationId, {
      name: org.name,
      email: org.email,
      company: org.company,
      domain: companyDomainOf(org.email),
    });
    return organizationId;
  }

  private async domainTaken(domain: string): Promise<boolean> {
    return (await this.organizationByDomain(domain)) !== null;
  }

  private async organizationByDomain(domain: string): Promise<Readonly<{ id: string; allowMembers: boolean }> | null> {
    const [row] = await this.database.withStaff((tx) =>
      tx
        .select({ id: organization.id, allowMembers: organization.allowMembers })
        .from(organization)
        .where(eq(organization.emailDomain, domain))
        .limit(1),
    );
    return row ?? null;
  }

  /** The person's pending request; 404 unless they are still waiting. */
  private async pendingRequest(userId: string): Promise<PendingRequest> {
    if ((await this.accounts.approvalStatus(userId)) !== "pending") throw noRequest();
    const [row] = await this.database.withStaff((tx) =>
      tx
        .select({ organizationId: organizationMembership.organizationId, role: organizationMembership.role })
        .from(organizationMembership)
        .where(and(eq(organizationMembership.userId, userId), eq(organizationMembership.status, "pending")))
        .limit(1),
    );
    if (!row) throw noRequest();
    return { organizationId: row.organizationId, kind: kindOf(row.role) };
  }
}
