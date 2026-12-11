"use client";

import { useRef, useState, type ReactNode, type RefObject, type SubmitEvent } from "react";
import { useTranslations } from "next-intl";
import type { ApiResult } from "../../lib/api/result";
import type { BankVerification, OnboardingResponse, TaxForm, TaxVerification } from "@melp/contracts/draft";
import { readFormText } from "../../lib/form-data";
import { SelectMenu } from "../form/select-menu";
import { useDateFormat } from "../format/use-date-format";
import { failureKey, type FailureKey, type OnboardingApi } from "./onboarding-api";
import { Fact, Note, OtherActor, Problem } from "./onboarding-parts";

type Props = Readonly<{
  tax: TaxVerification | null;
  bank: BankVerification | null;
  canAct: boolean;
  primary: boolean;
  api: OnboardingApi;
  onSaved: (data: OnboardingResponse) => void;
}>;

/**
 * Tax and bank details. Numbers are typed here and sent once; afterwards the
 * page only ever shows the masked value the API returns. Nothing typed is
 * stored in the browser: a failed send keeps the fields as they are.
 */
export function VerificationPanel({ tax, bank, canAct, primary, api, onSaved }: Props) {
  const t = useTranslations("Onboarding");
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  if (tax === null || bank === null) return <Note>{t("notConnectedGate")}</Note>;
  if (tax.status === "locked" && bank.status === "locked") return <Note>{t("verificationLocked")}</Note>;
  // one red primary per view: it goes to the first of the two that needs details
  const taxNeedsDetails = tax.status === "not_started" || tax.status === "rejected";
  return (
    <div className="grid gap-4">
      <Note>{t("verificationIntro")}</Note>
      <div className="grid items-start gap-4 @[720px]:grid-cols-2">
        <TaxCard tax={tax} canAct={canAct} primary={primary && taxNeedsDetails} api={api} queueRef={queueRef} onSaved={onSaved} />
        <BankCard bank={bank} canAct={canAct} primary={primary && !taxNeedsDetails} api={api} queueRef={queueRef} onSaved={onSaved} />
      </div>
      {!canAct && <OtherActor stage="verification" />}
    </div>
  );
}

function Card({ id, title, children }: Readonly<{ id: string; title: string; children: ReactNode }>) {
  return (
    <section aria-labelledby={id} className="grid content-start gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_1px_var(--cb-line)]">
      {/* tabIndex -1: focus returns here after a successful send replaces the form; it is not a tab stop */}
      <h3 id={id} tabIndex={-1} className="text-[14px] font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** Tax and bank sends run one after another, so each response already includes the other's result and none arrives out of order. */
type SendQueue = RefObject<Promise<unknown>>;

/** Sends a verification form once at a time, after any other card's send, and reports a failure without clearing it. */
function useSend(cardId: string, queueRef: SendQueue, send: (form: FormData) => Promise<ApiResult<OnboardingResponse>> | null, onSaved: (data: OnboardingResponse) => void) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<FailureKey | null>(null);
  const inFlight = useRef(false);
  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inFlight.current) return;
    const form = new FormData(e.currentTarget);
    inFlight.current = true;
    setBusy(true);
    setFailure(null);
    const pending = queueRef.current.then(() => send(form));
    queueRef.current = pending;
    const result = await pending;
    inFlight.current = false;
    setBusy(false);
    if (result === null) return;
    if (result.kind !== "ok") {
      setFailure(failureKey(result));
      return;
    }
    onSaved(result.data);
    // the form gives way to the masked value on file: keep focus in this card
    requestAnimationFrame(() => document.getElementById(cardId)?.focus());
  };
  return { busy, failure, submit };
}

const TAX_CARD = "verification-tax";
const BANK_CARD = "verification-bank";

const VERIFICATION_STATUS = { in_review: "verifyInReview", verified: "verifyVerified", rejected: "verifyRejected" } as const;

function Masked({ masked, status, at, reason }: Readonly<{ masked: string; status: keyof typeof VERIFICATION_STATUS; at: string; reason?: string | null }>) {
  const t = useTranslations("Onboarding");
  const fmt = useDateFormat();
  return (
    <div className="grid gap-2">
      <dl>
        <Fact label={t("onFileLabel")}><span dir="ltr" className="tabular-nums">{masked}</span></Fact>
        <Fact label={t("statusLabel")}>{t(VERIFICATION_STATUS[status])} · <time dateTime={at}>{fmt.day(at)}</time></Fact>
      </dl>
      {reason && <p className="m-alert whitespace-pre-line text-[13px]" dir="auto">{reason}</p>}
    </div>
  );
}

type CardProps = Readonly<{ canAct: boolean; primary: boolean; api: OnboardingApi; queueRef: SendQueue; onSaved: (data: OnboardingResponse) => void }>;

function TaxCard({ tax, canAct, primary, api, queueRef, onSaved }: CardProps & Readonly<{ tax: TaxVerification }>) {
  const t = useTranslations("Onboarding");
  const forms = tax.status === "not_started" || tax.status === "rejected" ? tax.forms : [];
  const [taxForm, setTaxForm] = useState<TaxForm | "">(forms.length === 1 ? (forms[0] ?? "") : "");
  const [formMissing, setFormMissing] = useState(false);
  const { busy, failure, submit } = useSend(TAX_CARD, queueRef, (form) => {
    const choice = forms.find((f) => f === readFormText(form, "form"));
    if (!choice) {
      // the custom dropdown has no native "required" check, so say what is missing
      setFormMissing(true);
      document.getElementById("tax-form")?.focus();
      return null;
    }
    return api.submitTax({ form: choice, legalName: readFormText(form, "legalName").trim(), taxId: readFormText(form, "taxId").trim() });
  }, onSaved);

  return (
    <Card id={TAX_CARD} title={t("taxTitle")}>
      {tax.status === "locked" && <Note>{t("verificationLocked")}</Note>}
      {tax.status === "in_review" && <Masked masked={tax.masked} status="in_review" at={tax.submittedAt} />}
      {tax.status === "verified" && <Masked masked={tax.masked} status="verified" at={tax.verifiedAt} />}
      {tax.status === "rejected" && <Masked masked={tax.masked} status="rejected" at={tax.rejectedAt} reason={tax.reason} />}
      {(tax.status === "not_started" || tax.status === "rejected") && canAct && (
        <form onSubmit={(e) => void submit(e)} className="grid gap-3">
          <LabelledField id="tax-form" label={t("taxFormLabel")}>
            <SelectMenu
              id="tax-form"
              name="form"
              options={forms.map((f) => ({ value: f, label: t(`taxForm_${f}`) }))}
              value={taxForm}
              placeholder={t("choose")}
              required
              invalid={formMissing}
              describedBy={formMissing ? "tax-form-error" : undefined}
              onChange={(f) => {
                setTaxForm(f);
                setFormMissing(false);
              }}
            />
            {formMissing && <span id="tax-form-error" className="text-[12px] font-semibold text-(--m-red-700)">{t("errorRequired")}</span>}
          </LabelledField>
          <LabelledField id="tax-legalName" label={t("legalNameLabel")}>
            <input id="tax-legalName" name="legalName" className="m-input" required autoComplete="organization" dir="auto" />
          </LabelledField>
          <LabelledField id="tax-taxId" label={t("taxIdLabel")} hint={t("taxIdHint")}>
            <input id="tax-taxId" name="taxId" aria-describedby="tax-taxId-hint" className="m-input" required autoComplete="off" spellCheck={false} dir="ltr" />
          </LabelledField>
          {failure && <Problem id="tax-problem" failure={failure} />}
          <div><button type="submit" disabled={busy} aria-busy={busy} className={`m-btn ${primary ? "m-btn-primary" : "m-btn-ink"}`}>{t(busy ? "sending" : "sendTax")}</button></div>
        </form>
      )}
    </Card>
  );
}

function BankCard({ bank, canAct, primary, api, queueRef, onSaved }: CardProps & Readonly<{ bank: BankVerification }>) {
  const t = useTranslations("Onboarding");
  const { busy, failure, submit } = useSend(BANK_CARD, queueRef, (form) => api.submitBank({
    holder: readFormText(form, "holder").trim(),
    account: readFormText(form, "account").trim(),
    bankCode: readFormText(form, "bankCode").trim(),
    bankCountry: readFormText(form, "bankCountry").trim(),
  }), onSaved);

  return (
    <Card id={BANK_CARD} title={t("bankTitle")}>
      {bank.status === "locked" && <Note>{t("verificationLocked")}</Note>}
      {bank.status === "in_review" && <Masked masked={bank.masked} status="in_review" at={bank.submittedAt} />}
      {bank.status === "verified" && <Masked masked={bank.masked} status="verified" at={bank.verifiedAt} />}
      {bank.status === "rejected" && <Masked masked={bank.masked} status="rejected" at={bank.rejectedAt} reason={bank.reason} />}
      {(bank.status === "not_started" || bank.status === "rejected") && canAct && (
        <form onSubmit={(e) => void submit(e)} className="grid gap-3">
          <LabelledField id="bank-holder" label={t("holderLabel")}>
            <input id="bank-holder" name="holder" className="m-input" required autoComplete="organization" dir="auto" />
          </LabelledField>
          <LabelledField id="bank-account" label={t("accountLabel")}>
            <input id="bank-account" name="account" className="m-input" required autoComplete="off" spellCheck={false} dir="ltr" />
          </LabelledField>
          <LabelledField id="bank-bankCode" label={t("bankCodeLabel")}>
            <input id="bank-bankCode" name="bankCode" className="m-input" required autoComplete="off" spellCheck={false} dir="ltr" />
          </LabelledField>
          <LabelledField id="bank-bankCountry" label={t("bankCountryLabel")}>
            <input id="bank-bankCountry" name="bankCountry" className="m-input" required autoComplete="country-name" dir="auto" />
          </LabelledField>
          {failure && <Problem id="bank-problem" failure={failure} />}
          <div><button type="submit" disabled={busy} aria-busy={busy} className={`m-btn ${primary ? "m-btn-primary" : "m-btn-ink"}`}>{t(busy ? "sending" : "sendBank")}</button></div>
        </form>
      )}
    </Card>
  );
}

/** A labelled control; `id` is the control's own id. */
function LabelledField({ id, label, hint, children }: Readonly<{ id: string; label: string; hint?: string; children: ReactNode }>) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold">{label}</label>
      {children}
      {hint && <span id={`${id}-hint`} className="cb-faint text-[12px]">{hint}</span>}
    </div>
  );
}
