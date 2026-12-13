"use client";

import { useEffect, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  SupportTopicSchema,
  type SupportCase,
  type SupportCaseCreate,
  type SupportContact,
} from "@melp/contracts/draft";
import { Sheet } from "../../components/corbel/components/sheet";
import type { ApiResult } from "../../lib/api/result";
import { SelectMenu } from "../form/select-menu";
import {
  FIELD_ORDER,
  toRequest,
  validate,
  type CaseDraft,
  type CaseErrors,
  type FieldError,
  type FieldName,
} from "./case-fields";
import { accessLost, failureKey, type FailureKey } from "./support-model";
import { Problem } from "./support-parts";

type Props = Readonly<{
  /** Where focus goes once the sheet has closed: see useReturnFocus. */
  returnFocusTo?: () => string | false | null;
  open: boolean;
  /** The draft lives with the page: closing the sheet or a failed send keeps it; only a sent case clears it. */
  draft: CaseDraft;
  onDraftChange: (draft: CaseDraft) => void;
  contact: SupportContact;
  onSubmit: (request: SupportCaseCreate) => Promise<ApiResult<SupportCase>>;
  /** The case was received; called only while this form is still open. */
  onCreated: (item: SupportCase) => void;
  /** The session ended or access was withdrawn while sending: the page stops showing cases (the draft is kept). */
  onAccessLost: (failure: FailureKey) => void;
  onClose: () => void;
}>;

const FORM_ID = "support-case-form";
const fieldId = (name: FieldName) => `support-case-${name}`;

/** Open a case: a subject, what it is about and a description, kept as a draft until Melp receives it. */
export function CaseForm({
  returnFocusTo,
  open,
  draft,
  onDraftChange,
  contact,
  onSubmit,
  onCreated,
  onAccessLost,
  onClose,
}: Props) {
  const t = useTranslations("Support");
  const tCommon = useTranslations("Common");
  const [wasOpen, setWasOpen] = useState(open);
  const [errors, setErrors] = useState<CaseErrors>({});
  const [busy, setBusy] = useState(false);
  /* set at once when a send starts (state lags a render), so no close path slips past while it is in flight */
  const sending = useRef(false);
  const [failure, setFailure] = useState<FailureKey | null>(null);
  /* each opening starts without old errors; the draft itself stays */
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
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
    onDraftChange({ ...draft, [name]: value });
    if (errors[name]) setErrors((e) => ({ ...e, [name]: undefined }));
  };
  const close = () => {
    // waits while sending, so the answer (the new case, or why it failed) is shown with the draft
    if (!busy && !sending.current) onClose();
  };

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const found = validate(draft);
    setErrors(found);
    const first = FIELD_ORDER.find((name) => found[name]);
    if (first) {
      requestAnimationFrame(() => document.getElementById(fieldId(first))?.focus());
      return;
    }
    const request = toRequest(draft);
    if (request === null) return;
    const sentFrom = opening.current;
    setFailure(null);
    setBusy(true);
    sending.current = true;
    const result = await onSubmit(request);
    sending.current = false;
    if (opening.current !== sentFrom) return;
    setBusy(false);
    if (result.kind === "ok") {
      onCreated(result.data);
      return;
    }
    const failed = failureKey(result);
    if (accessLost(failed)) onAccessLost(failed);
    else setFailure(failed);
  };

  const errorCount = Object.values(errors).filter(Boolean).length;
  const topics = SupportTopicSchema.options.map((topic) => ({ value: topic, label: t(`topic_${topic}`) }));
  const footer = (
    <>
      <button
        type="button"
        className="m-btn aria-disabled:cursor-progress aria-disabled:opacity-60"
        aria-disabled={busy || undefined}
        onClick={close}
      >
        {t("cancel")}
      </button>
      <button
        type="submit"
        form={FORM_ID}
        className="m-btn m-btn-primary aria-disabled:cursor-progress aria-disabled:opacity-60"
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
      >
        {busy ? t("sending") : t("send")}
      </button>
    </>
  );

  return (
    <Sheet
      open={open}
      onClose={close}
      returnFocusTo={returnFocusTo}
      title={t("newCaseTitle")}
      closeLabel={tCommon("close")}
      footer={footer}
    >
      <form
        id={FORM_ID}
        onSubmit={(e) => void submit(e)}
        noValidate
        className="grid gap-4.5"
        aria-describedby="support-case-intro"
      >
        <p id="support-case-intro" className="cb-muted text-[13px] leading-relaxed">
          {t("newCaseIntro")}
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
        <Field name="subject" label={t("field_subject")} hint={t("subjectHint")} error={errors.subject}>
          {(common) => (
            <input
              id={common.id}
              name="subject"
              className="m-input"
              autoComplete="off"
              dir="auto"
              required
              readOnly={busy}
              aria-invalid={common.invalid || undefined}
              aria-describedby={common.describedBy}
              value={draft.subject}
              onChange={(e) => set("subject", e.target.value)}
            />
          )}
        </Field>
        <Field name="topic" label={t("field_topic")} error={errors.topic}>
          {(common) => (
            <SelectMenu
              {...common}
              options={topics}
              value={draft.topic}
              placeholder={t("choose")}
              busy={busy}
              onChange={(v) => set("topic", v)}
            />
          )}
        </Field>
        <Field name="description" label={t("field_description")} hint={t("descriptionHint")} error={errors.description}>
          {(common) => (
            <textarea
              id={common.id}
              name="description"
              className="m-input min-h-40 py-2.5 leading-relaxed"
              dir="auto"
              required
              readOnly={busy}
              aria-invalid={common.invalid || undefined}
              aria-describedby={common.describedBy}
              value={draft.description}
              onChange={(e) => set("description", e.target.value)}
            />
          )}
        </Field>
        {/* creation progress, announced: sending, then the case appears in the list once Melp has it */}
        <p role="status" className="cb-muted text-[12.5px] empty:hidden">
          {busy ? t("sendingStatus") : ""}
        </p>
        {failure && (
          <div className="grid gap-2">
            <Problem failure={failure} kept="keptDraft" />
            <p className="cb-muted grid gap-0.5 text-[12.5px]">
              <span>{t("failContact")}</span>
              <a
                href={`mailto:${contact.email}`}
                className="w-fit font-semibold underline underline-offset-2"
                dir="ltr"
              >
                {contact.email}
              </a>
            </p>
          </div>
        )}
      </form>
    </Sheet>
  );
}

type Common = Readonly<{ id: string; invalid: boolean; describedBy: string | undefined; required: boolean }>;

/** A labelled field with its hint and error; the control comes from the caller, wired to both. */
function Field({
  name,
  label,
  hint,
  error,
  children,
}: Readonly<{
  name: FieldName;
  label: string;
  hint?: string;
  error: FieldError | undefined;
  children: (common: Common) => ReactNode;
}>) {
  const t = useTranslations("Support");
  const id = fieldId(name);
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
    .filter((part) => part !== null)
    .join(" ");
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
      </label>
      {hint && (
        <span id={`${id}-hint`} className="cb-faint text-[12px]">
          {hint}
        </span>
      )}
      {children({ id, invalid: Boolean(error), describedBy: described === "" ? undefined : described, required: true })}
      {error && (
        <span id={`${id}-error`} className="text-[12px] font-semibold text-(--m-red-700)">
          {t(`error_${error}`)}
        </span>
      )}
    </div>
  );
}
