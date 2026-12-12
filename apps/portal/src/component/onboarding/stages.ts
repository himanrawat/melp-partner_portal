import type { BankVerification, OnboardingResponse, TaxVerification } from "@melp/contracts/draft";
import type { PartnerRole } from "../../components/shell/nav";

/** The onboarding gates in order (docs/PHASES.md, UI-2). */
export const STAGE_IDS = ["application", "approval", "agreement", "verification", "training"] as const;
export type StageId = (typeof STAGE_IDS)[number];

/**
 * - action: the partner has something to do
 * - waiting: with Melp or a provider
 * - blocked: stopped by a decision
 * - locked: an earlier gate comes first
 * - unknown: no status source yet (before B-2, or training before B-8)
 */
export type StageStatus = "done" | "action" | "waiting" | "blocked" | "locked" | "unknown";
export type Stage = Readonly<{ id: StageId; status: StageStatus }>;

function applicationStatus(data: OnboardingResponse): StageStatus {
  switch (data.application.status) {
    case "not_started":
    case "draft":
    case "changes_requested":
      return "action";
    default:
      return "done";
  }
}

function approvalStatus(data: OnboardingResponse): StageStatus {
  switch (data.application.status) {
    case "submitted":
      return "waiting";
    case "approved":
      return "done";
    case "rejected":
      return "blocked";
    default:
      return "locked";
  }
}

function agreementStatus(data: OnboardingResponse): StageStatus {
  switch (data.agreement.status) {
    case "ready":
    case "declined":
      return "action";
    case "sent":
      return "waiting";
    case "signed":
      return "done";
    case "locked":
      return "locked";
  }
}

type Verification = TaxVerification | BankVerification;

/** Tax and bank are one gate: it needs the partner while either still needs details. */
function verificationStatus(data: OnboardingResponse): StageStatus {
  const both: readonly Verification[] = [data.tax, data.bank];
  if (both.every((v) => v.status === "verified")) return "done";
  if (both.some((v) => v.status === "not_started" || v.status === "rejected")) return "action";
  if (both.some((v) => v.status === "in_review")) return "waiting";
  return "locked";
}

function trainingStatus(data: OnboardingResponse): StageStatus {
  switch (data.training.status) {
    case "assigned":
      return "action";
    case "complete":
      return "done";
    case "unavailable":
      return "unknown";
    case "locked":
      return "locked";
  }
}

const STATUS_OF: Readonly<Record<StageId, (data: OnboardingResponse) => StageStatus>> = {
  application: applicationStatus,
  approval: approvalStatus,
  agreement: agreementStatus,
  verification: verificationStatus,
  training: trainingStatus,
};

/**
 * Each gate's status. With no onboarding source (`null`, before B-2) only the
 * application can be started; every later gate is unknown, never "done".
 */
export function stagesOf(data: OnboardingResponse | null): readonly Stage[] {
  return STAGE_IDS.map((id) => {
    if (data === null) return { id, status: id === "application" ? "action" : "unknown" };
    return { id, status: STATUS_OF[id](data) };
  });
}

/** The gate to look at first: the earliest that is not done or locked, or the last one. */
export function currentStage(stages: readonly Stage[]): StageId {
  const open = stages.find((s) => s.status === "action" || s.status === "waiting" || s.status === "blocked");
  return (open ?? stages.at(-1) ?? { id: "application" }).id;
}

/**
 * Who may act on each gate. Presentation only, as in nav.ts: the API decides.
 * Partner admins apply and sign; finance may also give tax and bank details.
 */
const ACTORS: Readonly<Record<StageId, readonly PartnerRole[]>> = {
  application: ["partner_admin"],
  approval: [],
  agreement: ["partner_admin"],
  verification: ["partner_admin", "partner_finance"],
  training: ["partner_admin"],
};

export function canAct(role: PartnerRole, stage: StageId): boolean {
  return ACTORS[stage].includes(role);
}

/** Onboarding is finished only when the source says every gate is done; with no source it never is. */
export function onboardingDone(data: OnboardingResponse | null): boolean {
  return stagesOf(data).every((s) => s.status === "done");
}
