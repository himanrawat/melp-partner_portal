import type { OnboardingResponse } from "@melp/contracts";
import type { PartnerRole } from "../../components/shell/nav";

/** The onboarding gates in order (ADR 0013): the application, Melp's review, the agreement and payout details. */
export const STAGE_IDS = ["application", "approval", "agreement", "payout"] as const;
export type StageId = (typeof STAGE_IDS)[number];

/**
 * - action: the partner has something to do
 * - waiting: with Melp
 * - locked: an earlier gate comes first
 * - unknown: no status source (the record could not be read, or the role does not see payout details)
 */
export type StageStatus = "done" | "action" | "waiting" | "locked" | "unknown";
export type Stage = Readonly<{ id: StageId; status: StageStatus }>;

function applicationStatus(data: OnboardingResponse): StageStatus {
  return data.application.status === "not_started" || data.application.status === "draft" ? "action" : "done";
}

function approvalStatus(data: OnboardingResponse): StageStatus {
  switch (data.application.status) {
    case "submitted":
      return "waiting";
    case "approved":
      return "done";
    default:
      return "locked";
  }
}

function agreementStatus(data: OnboardingResponse): StageStatus {
  switch (data.agreement.status) {
    case "ready":
      return "action";
    case "accepted":
      return "done";
    case "locked":
      return "locked";
  }
}

function payoutStatus(data: OnboardingResponse): StageStatus {
  switch (data.payout?.status) {
    case undefined:
      return "unknown";
    case "locked":
      return "locked";
    case "in_review":
      return "waiting";
    case "verified":
      return "done";
    default:
      return "action";
  }
}

const STATUS_OF: Readonly<Record<StageId, (data: OnboardingResponse) => StageStatus>> = {
  application: applicationStatus,
  approval: approvalStatus,
  agreement: agreementStatus,
  payout: payoutStatus,
};

/** Each gate's status. Without a record (`null`) only the application can be started; later gates are unknown, never "done". */
export function stagesOf(data: OnboardingResponse | null): readonly Stage[] {
  return STAGE_IDS.map((id) => {
    if (data === null) return { id, status: id === "application" ? "action" : "unknown" };
    return { id, status: STATUS_OF[id](data) };
  });
}

/** The gate to look at first: the earliest that needs someone, or the last one. */
export function currentStage(stages: readonly Stage[]): StageId {
  const open = stages.find((s) => s.status === "action" || s.status === "waiting");
  return (open ?? stages.at(-1) ?? { id: "application" }).id;
}

/**
 * Who may act on each gate. Presentation only, as in nav.ts: the API decides.
 * Partner admins apply and accept the agreement; finance may also send payout details.
 */
const ACTORS: Readonly<Record<StageId, readonly PartnerRole[]>> = {
  application: ["partner_admin"],
  approval: [],
  agreement: ["partner_admin"],
  payout: ["partner_admin", "partner_finance"],
};

export function canAct(role: PartnerRole, stage: StageId): boolean {
  return ACTORS[stage].includes(role);
}

/**
 * Why Home and Earnings remind this reader about payout details: they were
 * put off ("Add later") or Melp rejected them. Null when nothing is asked of
 * the reader, or their role does not see payout details.
 */
export function payoutReminder(data: OnboardingResponse | null): "deferred" | "rejected" | null {
  const status = data?.payout?.status;
  return status === "deferred" || status === "rejected" ? status : null;
}
