"use client";

import { useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { ArrowUpRight, CircleAlert, LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import type { OnboardingResponse } from "@melp/contracts";
import type { ApiResult } from "../../lib/api/result";
import { failureKey, type FailureKey, type OnboardingApi } from "./onboarding-api";
import { Problem } from "./onboarding-parts";
import { PayoutFields } from "./payout-fields";
import {
  AGREEMENT_KEYS,
  agreementPrefill,
  payoutPrefill,
  toAcceptance,
  toPayoutDetails,
  validateAgreement,
  validatePayout,
  type AgreementKey,
  type FormErrors,
  type FormValues,
  type PayoutKey,
} from "./setup-fields";
import { StepFrame, TextField, type StepProgress } from "./step-frame";

type StepProps = Readonly<{
  data: OnboardingResponse;
  api: OnboardingApi;
  titleId: string;
  progress: StepProgress;
  /** Signs out; the step's answers are not kept, as nothing was sent yet. */
  onLeave: () => void;
  leaving: boolean;
  onSaved: (data: OnboardingResponse) => void;
}>;

/** One change in flight at a time; a failure is kept to say why, and what was typed stays. */
function useSend(onSaved: (data: OnboardingResponse) => void) {
  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState<FailureKey | null>(null);
  const inFlight = useRef(false);
  const send = async (which: string, call: () => Promise<ApiResult<OnboardingResponse>>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(which);
    setFailure(null);
    const result = await call();
    inFlight.current = false;
    setBusy(null);
    if (result.kind !== "ok") {
      setFailure(failureKey(result));
      return;
    }
    onSaved(result.data);
  };
  return { busy, failure, send };
}

/** Focuses the first field with an error; true when there is one. */
function focusFirstError<K extends string>(
  errors: FormErrors<K>,
  idOf: (key: K) => string,
  keys: readonly K[],
): boolean {
  const first = keys.find((k) => errors[k]);
  if (first === undefined) return false;
  document.getElementById(idOf(first))?.focus();
  return true;
}

function ErrorSummary({ count }: Readonly<{ count: number }>) {
  const t = useTranslations("Onboarding");
  if (count === 0) return null;
  return (
    <p role="alert" className="m-alert text-[13px]" data-tone="error">
      <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
      {t("fixFields", { count })}
    </p>
  );
}

function SignOut({
  onLeave,
  leaving,
  disabled,
}: Readonly<{ onLeave: () => void; leaving: boolean; disabled: boolean }>) {
  const tCommon = useTranslations("Common");
  return (
    <button
      type="button"
      className="m-btn m-btn-quiet"
      onClick={onLeave}
      disabled={disabled || leaving}
      aria-busy={leaving}
    >
      <LogOut size={16} strokeWidth={1.8} aria-hidden="true" />
      {tCommon("signOut")}
    </button>
  );
}

const AGREEMENT_FORM = "agreement";
const agreementId = (key: AgreementKey) => `${AGREEMENT_FORM}-${key}`;
const AGREEMENT_AUTOCOMPLETE: Readonly<Partial<Record<AgreementKey, string>>> = {
  legalName: "organization",
  address: "street-address",
  city: "address-level2",
  postalCode: "postal-code",
  signerName: "name",
  signerTitle: "organization-title",
};

/**
 * Accept the partner agreement (ADR 0013), once Melp approved the
 * application. The company and signer come from the application; only the
 * registered address is new. The version shown is the one accepted.
 */
export function AgreementStep({ data, api, titleId, progress, onLeave, leaving, onSaved }: StepProps) {
  const t = useTranslations("Onboarding");
  const answers = data.application.status === "approved" ? data.application.answers : null;
  const [values, setValues] = useState<FormValues<AgreementKey>>(() => agreementPrefill(answers));
  const [errors, setErrors] = useState<FormErrors<AgreementKey>>({});
  const [accepted, setAccepted] = useState(false);
  const [unticked, setUnticked] = useState(false);
  const { busy, failure, send } = useSend(onSaved);
  if (data.agreement.status !== "ready") return null;
  const { version, documentUrl } = data.agreement;

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Every problem at once, the unticked box included, so the count is right the first time.
    const found = validateAgreement(values);
    setErrors(found);
    setUnticked(!accepted);
    if (focusFirstError(found, agreementId, AGREEMENT_KEYS)) return;
    if (!accepted) {
      document.getElementById(`${AGREEMENT_FORM}-accept`)?.focus();
      return;
    }
    void send("accept", () => api.acceptAgreement(toAcceptance(values, version)));
  };
  const change = (key: AgreementKey, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const errorCount = Object.values(errors).filter(Boolean).length + (unticked && !accepted ? 1 : 0);

  return (
    <StepFrame
      formId={AGREEMENT_FORM}
      titleId={titleId}
      progress={progress}
      title={t("agreementTitle")}
      intro={t("agreementIntro")}
      leave={<SignOut onLeave={onLeave} leaving={leaving} disabled={busy !== null} />}
      footer={
        <button
          type="submit"
          disabled={busy !== null}
          aria-busy={busy !== null}
          className="m-btn m-btn-primary ms-auto px-6"
        >
          {t(busy ? "accepting" : "acceptAgreement")}
        </button>
      }
      onSubmit={submit}
    >
      <ErrorSummary count={errorCount} />
      {documentUrl && (
        <a href={documentUrl} target="_blank" rel="noreferrer" className="m-btn w-fit">
          {t("readAgreement", { version })}
          <ArrowUpRight size={15} className="rtl:-scale-x-100" aria-hidden="true" />
          <span className="sr-only">{t("opensNewTab")}</span>
        </a>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {AGREEMENT_KEYS.map((key) => {
          const error = errors[key];
          return (
            <TextField
              key={key}
              id={agreementId(key)}
              label={t(`agreement_${key}`)}
              value={values[key]}
              error={error && t(error === "required" ? "errorRequired" : "errorInvalid")}
              autoComplete={AGREEMENT_AUTOCOMPLETE[key]}
              wide={key === "legalName" || key === "address"}
              onChange={(v) => change(key, v)}
            />
          );
        })}
      </div>
      <div className="grid gap-1.5">
        <label className="flex items-start gap-3 text-[14px] leading-6">
          <input
            id={`${AGREEMENT_FORM}-accept`}
            type="checkbox"
            checked={accepted}
            required
            aria-invalid={unticked && !accepted ? true : undefined}
            aria-describedby={unticked && !accepted ? `${AGREEMENT_FORM}-accept-error` : undefined}
            className="mt-1 h-4.5 w-4.5 flex-none accent-(--m-red)"
            onChange={(e) => setAccepted(e.target.checked)}
          />
          <span>{t("acceptLabel", { version, company: values.legalName.trim() || t("yourCompany") })}</span>
        </label>
        {unticked && !accepted && (
          <span id={`${AGREEMENT_FORM}-accept-error`} className="text-[12px] font-semibold text-(--m-red-700)">
            {t("errorAccept")}
          </span>
        )}
      </div>
      {failure && <Problem id={`${AGREEMENT_FORM}-problem`} failure={failure} />}
    </StepFrame>
  );
}

const PAYOUT_FORM = "payout";
const payoutId = (key: PayoutKey) => `${PAYOUT_FORM}-${key}`;

/**
 * Payout details (ADR 0013): saved for Melp to verify, or "Add later", which
 * opens the workspace and leaves a reminder on Home and Earnings.
 */
export function PayoutStep({ data, api, titleId, progress, onLeave, leaving, onSaved }: StepProps) {
  const t = useTranslations("Onboarding");
  const holder = data.agreement.status === "accepted" ? data.agreement.legalName : "";
  const [values, setValues] = useState<FormValues<PayoutKey>>(() => payoutPrefill(holder));
  const [errors, setErrors] = useState<FormErrors<PayoutKey>>({});
  const { busy, failure, send } = useSend(onSaved);

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found = validatePayout(values);
    setErrors(found);
    if (focusFirstError(found, payoutId, ["holder", "taxId", "account", "bankCode"])) return;
    void send("save", () => api.sendPayout(toPayoutDetails(values)));
  };
  const change = (key: PayoutKey, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const footer = (
    <>
      <button
        type="button"
        className="m-btn"
        disabled={busy !== null}
        aria-busy={busy === "later"}
        onClick={() => void send("later", api.deferPayout)}
      >
        {t("addLater")}
      </button>
      <button
        type="submit"
        disabled={busy !== null}
        aria-busy={busy === "save"}
        className="m-btn m-btn-primary ms-auto px-6"
      >
        {t(busy === "save" ? "sending" : "savePayout")}
      </button>
    </>
  );

  return (
    <StepFrame
      formId={PAYOUT_FORM}
      titleId={titleId}
      progress={progress}
      title={t("payoutTitle")}
      intro={t("payoutIntro")}
      leave={<SignOut onLeave={onLeave} leaving={leaving} disabled={busy !== null} />}
      footer={footer}
      onSubmit={submit}
    >
      <ErrorSummary count={Object.values(errors).filter(Boolean).length} />
      <PayoutFields idPrefix={PAYOUT_FORM} values={values} errors={errors} onChange={change} />
      <p className="cb-faint text-[12.5px]">{t("addLaterHint")}</p>
      {failure && <Problem id={`${PAYOUT_FORM}-problem`} failure={failure} />}
    </StepFrame>
  );
}

/** A short introduction to Melp, when one is configured; the one way on is the dashboard. */
export function IntroVideoStep({
  url,
  titleId,
  progress,
  onDone,
}: Readonly<{ url: string; titleId: string; progress: StepProgress; onDone: () => void }>) {
  const t = useTranslations("Onboarding");
  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    onDone();
  };
  return (
    <StepFrame
      formId="intro"
      titleId={titleId}
      progress={progress}
      title={t("introTitle")}
      intro={t("introBody")}
      footer={
        <button type="submit" className="m-btn m-btn-primary ms-auto px-6">
          {t("goToDashboard")}
        </button>
      }
      onSubmit={submit}
    >
      <VideoFrame url={url} title={t("introTitle")} />
    </StepFrame>
  );
}

function VideoFrame({ url, title }: Readonly<{ url: string; title: string }>): ReactNode {
  return (
    <video
      controls
      preload="metadata"
      src={url}
      aria-label={title}
      className="aspect-video w-full rounded-2xl bg-(--m-well)"
    />
  );
}
