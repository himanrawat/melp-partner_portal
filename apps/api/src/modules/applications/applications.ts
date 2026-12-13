import { Injectable } from "@nestjs/common";
import {
  ApplicationDraftSchema,
  type AgreementAcceptance,
  type ApplicationAnswers,
  type ApplicationDraft,
  type PayoutDetails,
} from "@melp/contracts";
import { schema } from "@melp/db";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { Tx } from "../../platform/database/database.js";

const { organizationMembership, partnerAgreement, partnerApplication, partnerPayout } = schema;

export type ApplicationStatus = "draft" | "submitted" | "approved";

export type ApplicationRow = Readonly<{
  organizationId: string;
  status: ApplicationStatus;
  draft: ApplicationDraft;
  answers: unknown;
  track: string | null;
  savedAt: Date;
  submittedAt: Date | null;
  decidedAt: Date | null;
}>;

/** What a new organization's draft starts with: what the person already told Melp. */
export type ApplicationPrefill = Readonly<{ name: string; email: string; company: string; domain: string | null }>;

export type AgreementRow = typeof partnerAgreement.$inferSelect;
export type PayoutRow = typeof partnerPayout.$inferSelect;
export type PayoutStatus = "deferred" | "in_review" | "verified" | "rejected";

/** "Ana Maria Silva" → first "Ana", last "Maria Silva": a starting point the person corrects if needed. */
export function splitName(name: string): Readonly<{ firstName: string; lastName: string }> {
  const [first = "", ...rest] = name.trim().split(/\s+/u);
  return { firstName: first, lastName: rest.join(" ") };
}

/** Fields each draft step may hold; anything else in a stored draft (fields the form no longer asks) is dropped. */
const DRAFT_FIELDS = {
  contact: Object.keys(ApplicationDraftSchema.shape.contact.unwrap().shape),
  company: Object.keys(ApplicationDraftSchema.shape.company.unwrap().shape),
  partnership: Object.keys(ApplicationDraftSchema.shape.partnership.unwrap().shape),
} as const;

function currentFields(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return {};
  const stored = raw as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(DRAFT_FIELDS).flatMap(([step, keys]) => {
      const values = stored[step];
      if (typeof values !== "object" || values === null) return [];
      return [[step, Object.fromEntries(Object.entries(values).filter(([key]) => keys.includes(key)))]];
    }),
  );
}

/** A partner admin's membership that may still fill in its application: Melp hasn't declined it. */
const APPLICANT_STATUSES = ["pending", "active"];
const ADMIN_ROLE = "partner_admin";

/**
 * The partner application table (ADR 0011), for the modules that need it in
 * their own transaction: access creates and approves applications, identity
 * asks whether onboarding still blocks a person, onboarding edits them.
 * Row-level security decides who may do each; these only shape the queries.
 */
@Injectable()
export class Applications {
  /**
   * The organization's draft, prefilled with what the person already gave:
   * name, work email, company and (for a company domain) its website. Call
   * inside the transaction that creates the organization.
   */
  async create(tx: Tx, organizationId: string, prefill: ApplicationPrefill): Promise<void> {
    const website = prefill.domain === null ? {} : { companyWebsite: `https://${prefill.domain}` };
    const draft: ApplicationDraft = {
      contact: { ...splitName(prefill.name), workEmail: prefill.email },
      company: { companyName: prefill.company, ...website },
    };
    await tx.insert(partnerApplication).values({ organizationId, draft });
  }

  /**
   * The organization whose application this person fills in: one where they
   * are the admin, pending or active. The session's active organization wins
   * when it is one of them; otherwise the newest. Null for anyone else.
   */
  async applicantOrganization(tx: Tx, userId: string, preferred: string | null): Promise<string | null> {
    const rows = await tx
      .select({ organizationId: organizationMembership.organizationId })
      .from(organizationMembership)
      .where(
        and(
          eq(organizationMembership.userId, userId),
          eq(organizationMembership.role, ADMIN_ROLE),
          inArray(organizationMembership.status, APPLICANT_STATUSES),
        ),
      )
      .orderBy(desc(organizationMembership.createdAt));
    const ids = rows.map((r) => r.organizationId);
    if (preferred !== null && ids.includes(preferred)) return preferred;
    return ids.at(0) ?? null;
  }

  /** Melp accepted (or created) this admin's organization: their membership is active. */
  async isAcceptedAdmin(tx: Tx, userId: string, organizationId: string): Promise<boolean> {
    const rows = await tx
      .select({ id: organizationMembership.id })
      .from(organizationMembership)
      .where(
        and(
          eq(organizationMembership.userId, userId),
          eq(organizationMembership.organizationId, organizationId),
          eq(organizationMembership.role, ADMIN_ROLE),
          eq(organizationMembership.status, "active"),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  /**
   * Onboarding still blocks this person (ADR 0011, ADR 0013): they are the
   * admin of an organization whose application is a draft, or whose approved
   * application still needs the agreement or a payout answer (details sent or
   * "Add later"). Runs in the person's own transaction, which reads their
   * organizations' agreement and payout rows through their own membership.
   */
  async onboardingRequired(tx: Tx, userId: string): Promise<boolean> {
    const rows = await tx
      .select({
        status: partnerApplication.status,
        membership: organizationMembership.status,
        agreement: partnerAgreement.organizationId,
        payout: partnerPayout.organizationId,
      })
      .from(partnerApplication)
      .innerJoin(organizationMembership, eq(organizationMembership.organizationId, partnerApplication.organizationId))
      .leftJoin(partnerAgreement, eq(partnerAgreement.organizationId, partnerApplication.organizationId))
      .leftJoin(partnerPayout, eq(partnerPayout.organizationId, partnerApplication.organizationId))
      .where(
        and(
          eq(organizationMembership.userId, userId),
          eq(organizationMembership.role, ADMIN_ROLE),
          inArray(organizationMembership.status, APPLICANT_STATUSES),
        ),
      );
    return rows.some(
      (row) =>
        row.status === "draft" ||
        (row.status === "approved" && row.membership === "active" && (row.agreement === null || row.payout === null)),
    );
  }

  async find(tx: Tx, organizationId: string): Promise<ApplicationRow | undefined> {
    const [row] = await tx
      .select()
      .from(partnerApplication)
      .where(eq(partnerApplication.organizationId, organizationId));
    if (!row) return undefined;
    const draft = ApplicationDraftSchema.safeParse(currentFields(row.draft));
    return {
      organizationId: row.organizationId,
      status: row.status as ApplicationStatus,
      draft: draft.success ? draft.data : {},
      answers: row.answers,
      track: row.track,
      savedAt: row.savedAt,
      submittedAt: row.submittedAt,
      decidedAt: row.decidedAt,
    };
  }

  /** Saves progress while the application is a draft. False when there is no draft to save into. */
  async saveDraft(tx: Tx, organizationId: string, draft: ApplicationDraft): Promise<boolean> {
    const updated = await tx
      .update(partnerApplication)
      .set({ draft, savedAt: sql`now()` })
      .where(and(eq(partnerApplication.organizationId, organizationId), eq(partnerApplication.status, "draft")))
      .returning({ organizationId: partnerApplication.organizationId });
    return updated.length > 0;
  }

  /** Starts a draft for an organization created before applications existed. */
  async startDraft(tx: Tx, organizationId: string, draft: ApplicationDraft): Promise<void> {
    await tx.insert(partnerApplication).values({ organizationId, draft });
  }

  /**
   * Submits the complete answers. Approved at once when Melp already accepted
   * the organization, submitted (waiting for Melp) otherwise. False when the
   * application is no longer a draft.
   */
  async submit(
    tx: Tx,
    input: Readonly<{ organizationId: string; userId: string; answers: ApplicationAnswers; accepted: boolean }>,
  ): Promise<boolean> {
    const updated = await tx
      .update(partnerApplication)
      .set({
        status: input.accepted ? "approved" : "submitted",
        answers: input.answers,
        track: input.answers.partnership.track,
        submittedAt: sql`now()`,
        submittedBy: input.userId,
        decidedAt: input.accepted ? sql`now()` : null,
      })
      .where(and(eq(partnerApplication.organizationId, input.organizationId), eq(partnerApplication.status, "draft")))
      .returning({ organizationId: partnerApplication.organizationId });
    return updated.length > 0;
  }

  /** Melp accepted the partner: a submitted application becomes approved. A draft stays a draft. */
  async approveSubmitted(tx: Tx, organizationId: string): Promise<void> {
    await tx
      .update(partnerApplication)
      .set({ status: "approved", decidedAt: sql`now()` })
      .where(and(eq(partnerApplication.organizationId, organizationId), eq(partnerApplication.status, "submitted")));
  }

  /** Each organization's application status; missing for organizations created before applications. */
  async statuses(tx: Tx, organizationIds: readonly string[]): Promise<ReadonlyMap<string, ApplicationStatus>> {
    if (organizationIds.length === 0) return new Map();
    const rows = await tx
      .select({ organizationId: partnerApplication.organizationId, status: partnerApplication.status })
      .from(partnerApplication)
      .where(inArray(partnerApplication.organizationId, [...organizationIds]));
    return new Map(rows.map((r) => [r.organizationId, r.status as ApplicationStatus]));
  }

  async agreement(tx: Tx, organizationId: string): Promise<AgreementRow | undefined> {
    const [row] = await tx.select().from(partnerAgreement).where(eq(partnerAgreement.organizationId, organizationId));
    return row;
  }

  /** Records the admin's acceptance. False when the agreement was already accepted. */
  async acceptAgreement(
    tx: Tx,
    input: Readonly<{ organizationId: string; userId: string; acceptance: AgreementAcceptance }>,
  ): Promise<boolean> {
    const { version, legalName, address, city, postalCode, signerName, signerTitle } = input.acceptance;
    const inserted = await tx
      .insert(partnerAgreement)
      .values({
        organizationId: input.organizationId,
        acceptedBy: input.userId,
        version,
        legalName,
        address,
        city,
        postalCode,
        signerName,
        signerTitle,
      })
      .onConflictDoNothing()
      .returning({ organizationId: partnerAgreement.organizationId });
    return inserted.length > 0;
  }

  /** Payout details, for admins and finance members (row-level security hides them from other roles). */
  async payout(tx: Tx, organizationId: string): Promise<PayoutRow | undefined> {
    const [row] = await tx.select().from(partnerPayout).where(eq(partnerPayout.organizationId, organizationId));
    return row;
  }

  /** Sends (or replaces) payout details for Melp to verify. */
  async sendPayout(
    tx: Tx,
    input: Readonly<{ organizationId: string; userId: string; details: PayoutDetails }>,
  ): Promise<void> {
    const values = {
      status: "in_review",
      taxId: input.details.taxId,
      accountHolder: input.details.holder,
      account: input.details.account.replaceAll(/[\s-]/g, "").toUpperCase(),
      bankCode: input.details.bankCode.toUpperCase(),
      submittedAt: sql`now()`,
      submittedBy: input.userId,
      decidedAt: null,
      reason: null,
      updatedAt: sql`now()`,
    } as const;
    await tx
      .insert(partnerPayout)
      .values({ organizationId: input.organizationId, ...values })
      .onConflictDoUpdate({ target: partnerPayout.organizationId, set: values });
  }

  /** "Add later" during onboarding. False when details (or a choice) already exist. */
  async deferPayout(tx: Tx, organizationId: string): Promise<boolean> {
    const inserted = await tx
      .insert(partnerPayout)
      .values({ organizationId, status: "deferred" })
      .onConflictDoNothing()
      .returning({ organizationId: partnerPayout.organizationId });
    return inserted.length > 0;
  }

  /** Melp's decision on sent details. False when no details wait for a decision. */
  async decidePayout(
    tx: Tx,
    organizationId: string,
    decision: Readonly<{ verified: true } | { verified: false; reason: string }>,
  ): Promise<boolean> {
    const set = decision.verified
      ? { status: "verified", reason: null }
      : { status: "rejected", reason: decision.reason };
    const updated = await tx
      .update(partnerPayout)
      .set({ ...set, decidedAt: sql`now()`, updatedAt: sql`now()` })
      .where(
        and(
          eq(partnerPayout.organizationId, organizationId),
          inArray(partnerPayout.status, ["in_review", "verified", "rejected"]),
        ),
      )
      .returning({ organizationId: partnerPayout.organizationId });
    return updated.length > 0;
  }

  /** Whether each organization accepted the agreement, and its payout status, for the staff list. */
  async setupSummaries(
    tx: Tx,
    organizationIds: readonly string[],
  ): Promise<ReadonlyMap<string, Readonly<{ agreementAccepted: boolean; payoutStatus: PayoutStatus | null }>>> {
    if (organizationIds.length === 0) return new Map();
    const ids = [...organizationIds];
    const agreements = await tx
      .select({ id: partnerAgreement.organizationId })
      .from(partnerAgreement)
      .where(inArray(partnerAgreement.organizationId, ids));
    const payouts = await tx
      .select({ id: partnerPayout.organizationId, status: partnerPayout.status })
      .from(partnerPayout)
      .where(inArray(partnerPayout.organizationId, ids));
    const accepted = new Set(agreements.map((a) => a.id));
    const statuses = new Map(payouts.map((p) => [p.id, p.status as PayoutStatus]));
    return new Map(
      ids.map((id) => [id, { agreementAccepted: accepted.has(id), payoutStatus: statuses.get(id) ?? null }]),
    );
  }
}
