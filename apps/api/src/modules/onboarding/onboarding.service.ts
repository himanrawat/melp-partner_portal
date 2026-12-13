import { Inject, Injectable } from "@nestjs/common";
import type {
  AgreementAcceptance,
  AgreementState,
  ApplicationAnswers,
  ApplicationDraft,
  ApplicationState,
  OnboardingResponse,
  PartnerTrack,
  PayoutDetails,
  PayoutState,
} from "@melp/contracts";
import { ApplicationAnswersSchema, PartnerTrackSchema } from "@melp/contracts";
import { schema } from "@melp/db";
import { and, eq } from "drizzle-orm";
import {
  Applications,
  type AgreementRow,
  type ApplicationRow,
  type PayoutRow,
} from "../applications/applications.public.js";
import { AuditWriter } from "../audit/audit.public.js";
import { IdentityService } from "../identity/identity.public.js";
import type { RequestIdentity } from "../../platform/auth/identity.js";
import { APP_CONFIG, type AppConfig } from "../../platform/config/config.js";
import { Database, type Tx } from "../../platform/database/database.js";
import type { TenantContext } from "../../platform/database/tenant-context.js";
import { ApiError } from "../../platform/errors/api-error.js";

const { organizationMembership } = schema;

const notApplicant = () =>
  new ApiError("forbidden", "Only your organization's admin fills in the partner application.");
const alreadySubmitted = () => new ApiError("conflict", "This application was already submitted.");
const notApprovedYet = () => new ApiError("conflict", "The agreement opens once Melp approves your application.");
const agreementChanged = () =>
  new ApiError("conflict", "The partner agreement has changed. Read the current version and accept it.");
const alreadyAccepted = () => new ApiError("conflict", "The partner agreement was already accepted.");
const agreementFirst = () => new ApiError("conflict", "Accept the partner agreement first.");
const alreadyAnswered = () => new ApiError("conflict", "Payout details were already sent or put off.");

/** Who sees and sends payout details (row-level security says the same, ADR 0013). */
const PAYOUT_ROLES: ReadonlySet<string> = new Set(["partner_admin", "partner_finance"]);
/** Characters of a tax or account number shown to partners: the last four, as on a card statement. */
const SHOWN_CHARACTERS = 4;

type Scope = Readonly<TenantContext & { role: string }>;

/**
 * The partner's onboarding (ADR 0011, ADR 0013). Before Melp approves: the
 * application, filled in by the organization's admin. After: the partner
 * agreement and payout details (or "Add later"). Active members read the
 * progress; admins and finance members see and send payout details.
 */
@Injectable()
export class OnboardingService {
  constructor(
    private readonly database: Database,
    private readonly applications: Applications,
    private readonly audit: AuditWriter,
    private readonly identity: IdentityService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** The admin's own organization; for other members, the active organization they may read. */
  async get(identity: RequestIdentity): Promise<OnboardingResponse> {
    return this.inScope(identity, (tx, scope) => this.respond(tx, scope));
  }

  async saveDraft(identity: RequestIdentity, draft: ApplicationDraft): Promise<OnboardingResponse> {
    const organizationId = await this.requireApplicant(identity);
    return this.asApplicant(organizationId, identity.userId, async (tx, scope) => {
      if (!(await this.applications.saveDraft(tx, organizationId, draft))) {
        if (await this.applications.find(tx, organizationId)) throw alreadySubmitted();
        await this.applications.startDraft(tx, organizationId, draft);
      }
      return this.respond(tx, scope);
    });
  }

  async submit(identity: RequestIdentity, answers: ApplicationAnswers): Promise<OnboardingResponse> {
    const organizationId = await this.requireApplicant(identity);
    if (!this.config.onboarding.tracks.includes(answers.partnership.track)) {
      throw new ApiError("validation_failed", "This partner track is not open for applications.", [
        { path: "partnership.track", message: "This partner track is not open for applications." },
      ]);
    }
    const { userId } = identity;
    return this.asApplicant(organizationId, userId, async (tx, scope) => {
      // An organization from before applications existed gets its row first.
      if (!(await this.applications.find(tx, organizationId)))
        await this.applications.startDraft(tx, organizationId, {});
      const accepted = await this.applications.isAcceptedAdmin(tx, userId, organizationId);
      if (!(await this.applications.submit(tx, { organizationId, userId, answers, accepted })))
        throw alreadySubmitted();
      await this.audit.write(tx, scope, {
        action: "application.submitted",
        targetType: "application",
        targetId: organizationId,
      });
      return this.respond(tx, scope);
    });
  }

  /** The accepted admin accepts the current agreement version, once. */
  async acceptAgreement(identity: RequestIdentity, acceptance: AgreementAcceptance): Promise<OnboardingResponse> {
    const organizationId = await this.requireApplicant(identity);
    return this.asApplicant(organizationId, identity.userId, async (tx, scope) => {
      const application = await this.applications.find(tx, organizationId);
      const accepted = await this.applications.isAcceptedAdmin(tx, identity.userId, organizationId);
      if (application?.status !== "approved" || !accepted) throw notApprovedYet();
      if (acceptance.version !== this.config.onboarding.agreementVersion) throw agreementChanged();
      if (!(await this.applications.acceptAgreement(tx, { organizationId, userId: identity.userId, acceptance })))
        throw alreadyAccepted();
      await this.audit.write(tx, scope, {
        action: "agreement.accepted",
        targetType: "agreement",
        targetId: organizationId,
      });
      return this.respond(tx, scope);
    });
  }

  /** An admin (during onboarding or later) or a finance member sends payout details for Melp to verify. */
  async sendPayout(identity: RequestIdentity, details: PayoutDetails): Promise<OnboardingResponse> {
    return this.inScope(identity, async (tx, scope) => {
      if (!PAYOUT_ROLES.has(scope.role))
        throw new ApiError("forbidden", "Only admins and finance members send payout details.");
      if (!(await this.applications.agreement(tx, scope.organizationId))) throw agreementFirst();
      await this.applications.sendPayout(tx, {
        organizationId: scope.organizationId,
        userId: identity.userId,
        details,
      });
      await this.audit.write(tx, scope, {
        action: "payout.submitted",
        targetType: "payout",
        targetId: scope.organizationId,
      });
      return this.respond(tx, scope);
    });
  }

  /** "Add later" during onboarding: the workspace opens; payouts wait for details. */
  async deferPayout(identity: RequestIdentity): Promise<OnboardingResponse> {
    const organizationId = await this.requireApplicant(identity);
    return this.asApplicant(organizationId, identity.userId, async (tx, scope) => {
      if (!(await this.applications.agreement(tx, organizationId))) throw agreementFirst();
      if (!(await this.applications.deferPayout(tx, organizationId))) throw alreadyAnswered();
      await this.audit.write(tx, scope, { action: "payout.deferred", targetType: "payout", targetId: organizationId });
      return this.respond(tx, scope);
    });
  }

  /** The admin's onboarding transaction when the person administers an organization, else the active organization's. */
  private async inScope<T>(identity: RequestIdentity, fn: (tx: Tx, scope: Scope) => Promise<T>): Promise<T> {
    const organizationId = await this.applicantOrganization(identity);
    if (organizationId) return this.asApplicant(organizationId, identity.userId, fn);
    const context = await this.identity.tenantContext(identity);
    return this.database.withTenant(context, async (tx) =>
      fn(tx, { ...context, role: await this.roleIn(tx, context.organizationId, context.userId) }),
    );
  }

  private asApplicant<T>(organizationId: string, userId: string, fn: (tx: Tx, scope: Scope) => Promise<T>): Promise<T> {
    return this.database.withApplicant(organizationId, userId, (tx) =>
      fn(tx, { organizationId, userId, actorKind: "partner_applicant", role: "partner_admin" }),
    );
  }

  private async roleIn(tx: Tx, organizationId: string, userId: string): Promise<string> {
    const [row] = await tx
      .select({ role: organizationMembership.role })
      .from(organizationMembership)
      .where(
        and(
          eq(organizationMembership.organizationId, organizationId),
          eq(organizationMembership.userId, userId),
          eq(organizationMembership.status, "active"),
        ),
      );
    return row?.role ?? "";
  }

  private applicantOrganization(identity: RequestIdentity): Promise<string | null> {
    return this.database.withUser(identity.userId, (tx) =>
      this.applications.applicantOrganization(tx, identity.userId, identity.activeOrganizationId ?? null),
    );
  }

  private async requireApplicant(identity: RequestIdentity): Promise<string> {
    const organizationId = await this.applicantOrganization(identity);
    if (!organizationId) throw notApplicant();
    return organizationId;
  }

  private async respond(tx: Tx, scope: Scope): Promise<OnboardingResponse> {
    const row = await this.applications.find(tx, scope.organizationId);
    const agreement =
      row?.status === "approved" ? await this.applications.agreement(tx, scope.organizationId) : undefined;
    const showPayout = PAYOUT_ROLES.has(scope.role);
    const payout = showPayout && agreement ? await this.applications.payout(tx, scope.organizationId) : undefined;
    const { agreementVersion, agreementUrl, introVideoUrl } = this.config.onboarding;
    return {
      tracks: [...this.config.onboarding.tracks],
      application: applicationState(row),
      agreement: agreementState(row, agreement, { version: agreementVersion, documentUrl: agreementUrl }),
      payout: showPayout ? payoutState(agreement !== undefined, payout) : null,
      introVideoUrl,
      refreshedAt: new Date().toISOString(),
    };
  }
}

function trackOf(row: ApplicationRow): PartnerTrack {
  return PartnerTrackSchema.parse(row.track);
}

function applicationState(row: ApplicationRow | undefined): ApplicationState {
  if (!row) return { status: "not_started" };
  switch (row.status) {
    case "draft":
      return { status: "draft", draft: row.draft, savedAt: row.savedAt.toISOString() };
    case "submitted":
      return {
        status: "submitted",
        track: trackOf(row),
        answers: ApplicationAnswersSchema.parse(row.answers),
        submittedAt: (row.submittedAt ?? row.savedAt).toISOString(),
        reviewer: null,
        expectedBy: null,
      };
    case "approved":
      return {
        status: "approved",
        track: trackOf(row),
        answers: ApplicationAnswersSchema.parse(row.answers),
        decidedAt: (row.decidedAt ?? row.savedAt).toISOString(),
        reviewer: null,
      };
  }
}

function agreementState(
  application: ApplicationRow | undefined,
  row: AgreementRow | undefined,
  current: Readonly<{ version: string; documentUrl: string | null }>,
): AgreementState {
  if (application?.status !== "approved") return { status: "locked" };
  if (!row) return { status: "ready", ...current };
  return {
    status: "accepted",
    version: row.version,
    documentUrl: current.documentUrl,
    legalName: row.legalName,
    address: row.address,
    city: row.city,
    postalCode: row.postalCode,
    signerName: row.signerName,
    signerTitle: row.signerTitle,
    acceptedAt: row.acceptedAt.toISOString(),
  };
}

/** "•••• 6819": never more than the last four characters reach the browser. */
function masked(value: string | null): string {
  return `•••• ${(value ?? "").slice(-SHOWN_CHARACTERS)}`;
}

function payoutState(agreementAccepted: boolean, row: PayoutRow | undefined): PayoutState {
  if (!agreementAccepted) return { status: "locked" };
  if (!row) return { status: "not_started" };
  if (row.status === "deferred") return { status: "deferred" };
  const sent = {
    holder: row.accountHolder ?? "",
    account: masked(row.account),
    taxId: masked(row.taxId),
    bankCode: row.bankCode ?? "",
    submittedAt: (row.submittedAt ?? row.updatedAt).toISOString(),
  };
  const decidedAt = (row.decidedAt ?? row.updatedAt).toISOString();
  if (row.status === "verified") return { status: "verified", ...sent, verifiedAt: decidedAt };
  if (row.status === "rejected")
    return { status: "rejected", ...sent, reason: row.reason ?? "", rejectedAt: decidedAt };
  return { status: "in_review", ...sent };
}
