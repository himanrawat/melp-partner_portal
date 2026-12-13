"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { StatePanel } from "../state/state-panel";
import type { DealKind, DealListResponse, Eligibility, RegisterRequest } from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { SelectMenu } from "../form/select-menu";
import { BackButton } from "./deal-detail";
import type { FailureKey } from "./deals-model";
import { Problem } from "./deals-parts";
import {
  groupsFor,
  toRequest,
  validate,
  type FieldDef,
  type FieldError,
  type FieldErrors,
  type FieldKey,
  type Values,
} from "./register-fields";

export const REGISTER_HEADING = "deal-register-title";
const fieldId = (key: FieldKey) => `register-${key}`;
const KINDS: readonly DealKind[] = ["deal", "referral"];

/** What became of a registration: the new record, or why it was not accepted. */
export type RegisterOutcome = Readonly<{ kind: "ok"; id: string }> | Readonly<{ kind: "failed"; failure: FailureKey }>;

export type RegisterProps = Readonly<{
  kind: DealKind;
  /** null before backend phase B-4: both kinds are offered and the API decides. */
  eligibility: DealListResponse["eligibility"] | null;
  onKind: (kind: DealKind) => void;
  onSubmit: (request: RegisterRequest) => Promise<RegisterOutcome>;
  /** Opens the new record; called only while this form is still shown. */
  onRegistered: (id: string) => void;
  onCancel: () => void;
  /** What was typed for this kind before, kept by the page while the form is away (a lost session, Back). */
  draft: Values | undefined;
  onDraft: (values: Values) => void;
}>;

export function RegisterForm({
  kind,
  eligibility,
  onKind,
  onSubmit,
  onRegistered,
  onCancel,
  draft,
  onDraft,
}: RegisterProps) {
  const t = useTranslations("Deals");
  const [values, setValues] = useState<Values>(draft ?? {});
  useEffect(() => onDraft(values), [onDraft, values]);
  const [errors, setErrors] = useState<FieldErrors>({});
  /*
   * Sending state and the outcome belong to this form: if the person leaves
   * while it is sending, the answer is not shown on a form opened later, and
   * it does not navigate away from whatever they moved on to.
   */
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<FailureKey | null>(null);
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);
  const kinds = KINDS.filter((k) => eligibility === null || eligibility[k].allowed);
  const groups = groupsFor(kind);

  const setField = (key: FieldKey, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    // the submit button stays focusable while sending (aria-disabled), so a repeat press is ignored here
    if (busy) return;
    const found = validate(kind, values);
    setErrors(found);
    const first = groups.flatMap((g) => g.fields).find((f) => found[f.key]);
    if (first) {
      // focus after React commits the error text and aria-invalid, so the field is read with its reason
      requestAnimationFrame(() => document.getElementById(fieldId(first.key))?.focus());
      return;
    }
    const request = toRequest(kind, values);
    if (request === null) return;
    setFailure(null);
    setBusy(true);
    /*
     * The URL changes at once on Cancel or Back, while the form unmounts only
     * when React renders the new view: an answer arriving in between must not
     * open the record after the person has left.
     */
    const sentFrom = window.location.href;
    const outcome = await onSubmit(request);
    if (!shown.current || window.location.href !== sentFrom) return;
    setBusy(false);
    if (outcome.kind === "ok") onRegistered(outcome.id);
    else setFailure(outcome.failure);
  };

  const errorCount = Object.values(errors).filter(Boolean).length;

  // a link can name a kind this account may not register: say why (the API's reason) and offer what it may
  const eligible = eligibility === null ? null : eligibility[kind];
  if (eligible !== null && !eligible.allowed) {
    return <NotAllowed kind={kind} reason={eligible.reason} allowed={kinds} onKind={onKind} onCancel={onCancel} />;
  }

  return (
    <div className="grid gap-4 max-sm:gap-3">
      <BackButton onBack={onCancel} busy={busy} />
      <Land immediate className="cb-pane grid max-w-4xl gap-5 p-5 sm:p-6" aria-labelledby={REGISTER_HEADING}>
        <header className="grid gap-1">
          {/* tabIndex -1: focus moves here when the form opens (focusHeading); it is not a tab stop */}
          <h2 id={REGISTER_HEADING} tabIndex={-1} className="text-[20px] font-semibold tracking-[-0.02em]">
            {t(`registerTitle_${kind}`)}
          </h2>
          <p className="cb-muted max-w-2xl text-[13.5px] leading-relaxed">{t(`registerIntro_${kind}`)}</p>
        </header>

        {kinds.length > 1 && (
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-[13px] font-semibold">{t("kindQuestion")}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {kinds.map((k) => (
                <label
                  key={k}
                  className={`flex cursor-pointer items-start gap-3 rounded-2xl p-3.5 shadow-[inset_0_0_0_1px_var(--cb-line)] ${k === kind ? "shadow-[inset_0_0_0_1.5px_var(--cb-text)]" : ""}`}
                >
                  <input
                    type="radio"
                    name="kind"
                    value={k}
                    checked={k === kind}
                    aria-disabled={busy || undefined}
                    onChange={() => {
                      if (!busy) onKind(k);
                    }}
                    className="mt-1 accent-(--cb-text)"
                  />
                  <span className="grid gap-0.5">
                    <span className="text-[13.5px] font-semibold">{t(`kind_${k}`)}</span>
                    <span className="cb-muted text-[12.5px]">{t(`kindHint_${k}`)}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-5" aria-describedby="register-required">
          <p id="register-required" className="cb-faint text-[12.5px]">
            {t("requiredNote")}
          </p>
          {errorCount > 0 && (
            <p role="alert" className="m-alert text-[13px]" data-tone="error">
              <CircleAlert
                size={18}
                strokeWidth={1.8}
                aria-hidden="true"
                className="mt-px flex-none text-(--m-red-700)"
              />
              <span>{t("fixFields", { count: errorCount })}</span>
            </p>
          )}
          {groups.map((group) => (
            <fieldset key={group.id} className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-3 text-[14px] font-semibold">{t(`group_${group.id}`)}</legend>
              {group.fields.map((field) => (
                <Field
                  key={field.key}
                  field={field}
                  value={values[field.key] ?? ""}
                  error={errors[field.key]}
                  busy={busy}
                  onChange={(v) => setField(field.key, v)}
                />
              ))}
            </fieldset>
          ))}
          {failure && <Problem failure={failure} kept="keptValues" />}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="m-btn m-btn-primary aria-disabled:cursor-progress aria-disabled:opacity-60"
              aria-disabled={busy || undefined}
              aria-busy={busy || undefined}
            >
              {t(busy ? "submitting" : `submit_${kind}`)}
            </button>
            {/* waits while sending, so the answer (the new record, or why it failed) is shown with the draft */}
            <button
              type="button"
              className="m-btn aria-disabled:cursor-progress aria-disabled:opacity-60"
              aria-disabled={busy || undefined}
              onClick={() => {
                if (!busy) onCancel();
              }}
            >
              {t("cancel")}
            </button>
          </div>
        </form>
      </Land>
    </div>
  );
}

const REGISTER_LABEL: Readonly<Record<DealKind, "registerDeal" | "registerReferral">> = {
  deal: "registerDeal",
  referral: "registerReferral",
};

function NotAllowed({
  kind,
  reason,
  allowed,
  onKind,
  onCancel,
}: Readonly<{
  kind: DealKind;
  reason: Extract<Eligibility, { allowed: false }>["reason"];
  allowed: readonly DealKind[];
  onKind: (kind: DealKind) => void;
  onCancel: () => void;
}>) {
  const t = useTranslations("Deals");
  return (
    <div className="grid gap-4 max-sm:gap-3">
      <BackButton onBack={onCancel} />
      <Land immediate className="cb-pane max-w-3xl p-5 sm:p-6" aria-labelledby={REGISTER_HEADING}>
        {/* focus moves to the heading when the view opens; the kinds this account may register are the way forward */}
        <StatePanel
          kind="noAccess"
          headingId={REGISTER_HEADING}
          focusableHeading
          title={t(`registerTitle_${kind}`)}
          description={t(`cannot_${reason}`, { kind: t(`kind_${kind}`) })}
          actions={
            allowed.length === 0
              ? undefined
              : allowed.map((k) => (
                  <button key={k} type="button" className="m-btn m-btn-primary" onClick={() => onKind(k)}>
                    {t(REGISTER_LABEL[k])}
                  </button>
                ))
          }
        />
      </Land>
    </div>
  );
}

function Field({
  field,
  value,
  error,
  busy,
  onChange,
}: Readonly<{
  field: FieldDef;
  value: string;
  error: FieldError | undefined;
  busy: boolean;
  onChange: (value: string) => void;
}>) {
  const t = useTranslations("Deals");
  const tOnb = useTranslations("Onboarding");
  const id = fieldId(field.key);
  const described = error ? `${id}-error` : undefined;
  // read-only while sending (not disabled), so the field keeps focus and what was sent stays what is shown
  const common = {
    id,
    name: field.key,
    required: !field.optional,
    readOnly: busy,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": described,
  } as const;
  return (
    <div className={`grid min-w-0 content-start gap-1.5 ${field.wide ? "sm:col-span-2" : ""}`}>
      <label htmlFor={id} className="text-[13px] font-semibold">
        {t(`field_${field.key}`)}
        {field.optional && <span className="cb-faint font-normal"> {t("optional")}</span>}
      </label>
      {field.type === "select" && (
        <SelectMenu
          id={id}
          name={field.key}
          options={(field.options ?? []).map((o) => ({ value: o, label: tOnb(`option_countryRegion.${o}`) }))}
          value={value}
          placeholder={t("choose")}
          invalid={Boolean(error)}
          describedBy={described}
          busy={busy}
          onChange={onChange}
        />
      )}
      {field.type === "textarea" && (
        <textarea
          {...common}
          className="m-input h-auto min-h-24 py-3"
          dir="auto"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {field.type !== "select" && field.type !== "textarea" && (
        <input
          {...common}
          className="m-input"
          type={field.type}
          inputMode={field.type === "number" ? "numeric" : undefined}
          min={field.type === "number" ? 1 : undefined}
          autoComplete={field.autoComplete}
          dir={field.type === "text" ? "auto" : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {error && (
        <span id={`${id}-error`} className="text-[12px] font-semibold text-(--m-red-700)">
          {t(error === "required" ? "errorRequired" : `errorInvalid_${field.type}`)}
        </span>
      )}
    </div>
  );
}
