"use client";

import { useRef, useState } from "react";
import { MessageSquareText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { AgreementState, ApplicationState, OnboardingResponse, PartnerTrack, TrainingState } from "@melp/contracts/draft";
import { Link } from "../../i18n/navigation";
import { HREF } from "../../components/shell/nav";
import { ProgressRing } from "../dashboard/progress-ring";
import { useDateFormat } from "../format/use-date-format";
import { ApplicationForm } from "./application-form";
import { initialValues } from "./application-fields";
import { failureKey, type FailureKey, type OnboardingApi } from "./onboarding-api";
import { Fact, Note, OtherActor, Problem } from "./onboarding-parts";

type ApplicationPanelProps = Readonly<{
  application: ApplicationState | null;
  tracks: readonly PartnerTrack[];
  email: string;
  canAct: boolean;
  primary: boolean;
  api: OnboardingApi;
  onSaved: (data: OnboardingResponse) => void;
}>;

/** The 4-step form while the application is open; afterwards, what was sent. */
export function ApplicationPanel({ application, tracks, email, canAct, primary, api, onSaved }: ApplicationPanelProps) {
  const t = useTranslations("Onboarding");
  const tTracks = useTranslations("Tracks");
  const fmt = useDateFormat();
  const state = application ?? { status: "not_started" as const };

  switch (state.status) {
    case "not_started":
    case "draft":
    case "changes_requested": {
      if (!canAct) return <><Note>{t("applicationOpen")}</Note><OtherActor stage="application" /></>;
      const draft = state.status === "not_started" ? null : state.draft;
      return (
        <div className="grid gap-4">
          {state.status === "changes_requested" && <ChangesRequested note={state.note} reviewer={state.reviewer} at={state.requestedAt} />}
          {state.status === "draft" && <p className="cb-faint text-[12px]"><time dateTime={state.savedAt}>{t("draftSaved", { time: fmt.moment(state.savedAt) })}</time></p>}
          <ApplicationForm tracks={tracks} initial={initialValues(draft, email, tracks)} api={api} primary={primary} onSaved={onSaved} />
        </div>
      );
    }
    case "submitted":
      return (
        <dl>
          <Fact label={t("trackLabel")}>{tTracks(state.track)}</Fact>
          <Fact label={t("submittedLabel")}><time dateTime={state.submittedAt}>{fmt.moment(state.submittedAt)}</time></Fact>
        </dl>
      );
    case "approved":
    case "rejected":
      return (
        <dl>
          <Fact label={t("trackLabel")}>{tTracks(state.track)}</Fact>
          <Fact label={t("decidedLabel")}><time dateTime={state.decidedAt}>{fmt.day(state.decidedAt)}</time></Fact>
        </dl>
      );
  }
}

function ChangesRequested({ note, reviewer, at }: Readonly<{ note: string; reviewer: string | null; at: string }>) {
  const t = useTranslations("Onboarding");
  const fmt = useDateFormat();
  return (
    <div className="m-alert grid gap-1 text-[13px]">
      <p className="flex items-center gap-2 font-semibold">
        <MessageSquareText size={16} strokeWidth={1.8} aria-hidden="true" />
        {reviewer === null ? t("changesTitle") : t("changesTitleNamed", { name: reviewer })}
      </p>
      <p className="whitespace-pre-line" dir="auto">{note}</p>
      <p className="cb-faint text-[12px]"><time dateTime={at}>{fmt.moment(at)}</time></p>
    </div>
  );
}

/** The wait for Melp's decision, with who is reviewing and when to expect it, when known. */
export function ApprovalPanel({ application }: Readonly<{ application: ApplicationState | null }>) {
  const t = useTranslations("Onboarding");
  const fmt = useDateFormat();
  if (application === null) return <Note>{t("notConnectedGate")}</Note>;
  switch (application.status) {
    case "not_started":
    case "draft":
      return <Note>{t("approvalLocked")}</Note>;
    case "changes_requested":
      return <Note>{t("approvalChanges")}</Note>;
    case "submitted":
      return (
        <div className="grid gap-2">
          <Note>{t("approvalWaiting")}</Note>
          <dl>
            <Fact label={t("reviewerLabel")}>{application.reviewer ?? t("reviewerUnassigned")}</Fact>
            <Fact label={t("expectedLabel")}>
              {application.expectedBy === null ? t("expectedUnknown") : <time dateTime={application.expectedBy}>{fmt.day(application.expectedBy)}</time>}
            </Fact>
          </dl>
        </div>
      );
    case "approved":
      return <Note>{t("approvalApproved", { date: fmt.day(application.decidedAt) })}</Note>;
    case "rejected":
      return (
        <div className="grid gap-2">
          <Note>{t("approvalRejected")}</Note>
          {application.reason && <p className="m-alert whitespace-pre-line text-[13px]" dir="auto">{application.reason}</p>}
        </div>
      );
  }
}

type AgreementPanelProps = Readonly<{
  agreement: AgreementState | null;
  canAct: boolean;
  primary: boolean;
  api: OnboardingApi;
  /** Opens the provider's signing page; the provider returns the person here afterwards. */
  openSigning: (url: string) => void;
}>;

/** The track agreement, signed at the e-signature provider. */
export function AgreementPanel({ agreement, canAct, primary, api, openSigning }: AgreementPanelProps) {
  const t = useTranslations("Onboarding");
  const fmt = useDateFormat();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<FailureKey | null>(null);
  const inFlight = useRef(false);

  if (agreement === null) return <Note>{t("notConnectedGate")}</Note>;

  const sign = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFailure(null);
    const result = await api.startSigning();
    inFlight.current = false;
    setBusy(false);
    if (result.kind === "ok") openSigning(result.data.url);
    else setFailure(failureKey(result));
  };

  switch (agreement.status) {
    case "locked":
      return <Note>{t("agreementLocked")}</Note>;
    case "sent":
      return (
        <div className="grid gap-2">
          <Note>{t("agreementSent")}</Note>
          <dl>
            <Fact label={t("versionLabel")}>{agreement.version}</Fact>
            <Fact label={t("sentLabel")}><time dateTime={agreement.sentAt}>{fmt.moment(agreement.sentAt)}</time></Fact>
          </dl>
        </div>
      );
    case "signed":
      return (
        <dl>
          <Fact label={t("versionLabel")}>{agreement.version}</Fact>
          <Fact label={t("signerLabel")}><span dir="auto">{agreement.signer}</span></Fact>
          <Fact label={t("signedLabel")}><time dateTime={agreement.signedAt}>{fmt.moment(agreement.signedAt)}</time></Fact>
        </dl>
      );
    case "ready":
    case "declined":
      return (
        <div className="grid gap-3">
          <Note>{t(agreement.status === "ready" ? "agreementReady" : "agreementDeclined", { version: agreement.version })}</Note>
          {failure && <Problem id="agreement-problem" failure={failure} />}
          {canAct ? (
            <div>
              <button type="button" className={`m-btn ${primary ? "m-btn-primary" : "m-btn-ink"}`} disabled={busy} aria-busy={busy} onClick={() => void sign()}>
                {t(busy ? "signOpening" : "signAction")}
              </button>
              <p className="cb-faint mt-2 text-[12px]">{t("signHint")}</p>
            </div>
          ) : (
            <OtherActor stage="agreement" />
          )}
        </div>
      );
  }
}

/** Required training: read from Enablement once B-8 connects it. */
export function TrainingPanel({ training }: Readonly<{ training: TrainingState | null }>) {
  const t = useTranslations("Onboarding");
  const locale = useLocale();
  const fmt = useDateFormat();
  if (training === null) return <Note>{t("notConnectedGate")}</Note>;
  switch (training.status) {
    case "locked":
      return <Note>{t("trainingLocked")}</Note>;
    case "unavailable":
      return <Note>{t("trainingUnavailable")}</Note>;
    case "complete":
      return <Note>{t("trainingComplete", { date: fmt.day(training.completedAt) })}</Note>;
    case "assigned":
      return (
        <div className="flex items-center gap-4">
          <ProgressRing share={training.completed / training.required} delay={0.3} locale={locale} />
          <div>
            <p className="text-[14px] font-semibold">{t("trainingProgress", { done: training.completed, total: training.required })}</p>
            <p className="cb-muted text-[12.5px]">{t("trainingAssigned")}</p>
            <Link href={HREF.enablement} className="mt-1 inline-block text-[13px] font-semibold underline underline-offset-[3px]">{t("openEnablement")}</Link>
          </div>
        </div>
      );
  }
}
