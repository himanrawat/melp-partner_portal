"use client";

import { useEffect, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import type { AffiliateDestination, AffiliateLink, AffiliateLinkCreate } from "@melp/contracts/draft";
import { Sheet } from "../../components/corbel/components/sheet";
import type { ApiResult } from "../../lib/api/result";
import { SelectMenu } from "../form/select-menu";
import { failureKey, type FailureKey } from "./affiliates-model";
import { Problem } from "./affiliates-parts";
import { EMPTY_LINK, FIELD_ORDER, toRequest, validate, type FieldError, type FieldName, type LinkErrors, type LinkValues } from "./link-fields";

type Props = Readonly<{
  open: boolean;
  destinations: readonly AffiliateDestination[];
  /** Days after a click that a sign-up is credited, when a policy is in force. */
  windowDays: number | null;
  onSubmit: (request: AffiliateLinkCreate) => Promise<ApiResult<AffiliateLink>>;
  /** The link was created; called only while this form is still open. */
  onCreated: (link: AffiliateLink) => void;
  onClose: () => void;
}>;

const FORM_ID = "affiliate-link-form";
const fieldId = (name: FieldName) => `affiliate-link-${name}`;

/** Create a tracking link: a name the partner recognises, and the Melp page it points to. */
export function LinkForm({ open, destinations, windowDays, onSubmit, onCreated, onClose }: Props) {
  const t = useTranslations("Affiliates");
  const tCommon = useTranslations("Common");
  const [wasOpen, setWasOpen] = useState(open);
  const [values, setValues] = useState<LinkValues>(EMPTY_LINK);
  const [errors, setErrors] = useState<LinkErrors>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<FailureKey | null>(null);
  /* each opening starts empty; the last values stay on screen while the sheet slides away */
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setValues(EMPTY_LINK);
      setErrors({});
      setFailure(null);
      setBusy(false);
    }
  }
  /* which opening a send started from: an answer that arrives after the form closed is dropped */
  const opening = useRef(0);
  useEffect(() => {
    if (open) opening.current += 1;
  }, [open]);

  const set = (name: FieldName, value: string) => {
    if (busy) return;
    setValues((v) => ({ ...v, [name]: value }));
    if (errors[name]) setErrors((e) => ({ ...e, [name]: undefined }));
  };
  const close = () => {
    // waits while sending, so the answer (the new link, or why it failed) is shown with what was typed
    if (!busy) onClose();
  };

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const found = validate(values, destinations);
    setErrors(found);
    const first = FIELD_ORDER.find((name) => found[name]);
    if (first) {
      requestAnimationFrame(() => document.getElementById(fieldId(first))?.focus());
      return;
    }
    const request = toRequest(values, destinations);
    if (request === null) return;
    const sentFrom = opening.current;
    setFailure(null);
    setBusy(true);
    const result = await onSubmit(request);
    if (opening.current !== sentFrom) return;
    setBusy(false);
    if (result.kind === "ok") onCreated(result.data);
    else setFailure(failureKey(result));
  };

  const errorCount = Object.values(errors).filter(Boolean).length;
  const footer = (
    <>
      <button type="button" className="m-btn aria-disabled:cursor-progress aria-disabled:opacity-60" aria-disabled={busy || undefined} onClick={close}>{t("cancel")}</button>
      <button type="submit" form={FORM_ID} className="m-btn m-btn-primary aria-disabled:cursor-progress aria-disabled:opacity-60" aria-disabled={busy || undefined} aria-busy={busy || undefined}>
        {busy ? t("creating") : t("create")}
      </button>
    </>
  );

  return (
    <Sheet open={open} onClose={close} title={t("createTitle")} closeLabel={tCommon("close")} footer={footer}>
      <form id={FORM_ID} onSubmit={(e) => void submit(e)} noValidate className="grid gap-4.5" aria-describedby="affiliate-link-intro">
        <p id="affiliate-link-intro" className="cb-muted text-[13px] leading-relaxed">
          {windowDays === null ? t("createIntroNoPolicy") : t("createIntro", { days: windowDays })}
        </p>
        {errorCount > 0 && (
          <p role="alert" className="m-alert text-[13px]" data-tone="error">
            <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
            <span>{t("fixFields", { count: errorCount })}</span>
          </p>
        )}
        <Field name="name" label={t("field_name")} hint={t("nameHint")} error={errors.name}>
          {(common) => <input id={common.id} name="name" className="m-input" autoComplete="off" dir="auto" required maxLength={80} readOnly={busy} aria-invalid={common.invalid || undefined} aria-describedby={common.describedBy} value={values.name} onChange={(e) => set("name", e.target.value)} />}
        </Field>
        <Field name="destinationId" label={t("field_destination")} error={errors.destinationId}>
          {(common) => <SelectMenu {...common} options={destinations.map((d) => ({ value: d.id, label: d.label }))} value={values.destinationId} placeholder={t("choose")} busy={busy} onChange={(v) => set("destinationId", v)} />}
        </Field>
        {failure && <Problem failure={failure} kept="keptValues" />}
      </form>
    </Sheet>
  );
}

type Common = Readonly<{ id: string; invalid: boolean; describedBy: string | undefined; required: boolean }>;

/** A labelled field with its hint and error; the control comes from the caller, wired to both. */
function Field({ name, label, hint, error, children }: Readonly<{
  name: FieldName; label: string; hint?: string; error: FieldError | undefined; children: (common: Common) => ReactNode;
}>) {
  const t = useTranslations("Affiliates");
  const id = fieldId(name);
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter((part) => part !== null).join(" ");
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold">{label}</label>
      {hint && <span id={`${id}-hint`} className="cb-faint text-[12px]">{hint}</span>}
      {children({ id, invalid: Boolean(error), describedBy: described === "" ? undefined : described, required: true })}
      {error && <span id={`${id}-error`} className="text-[12px] font-semibold text-(--m-red-700)">{t(`error_${error}`)}</span>}
    </div>
  );
}
