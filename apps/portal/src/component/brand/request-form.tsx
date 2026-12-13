"use client";

import { useEffect, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { CircleAlert, Megaphone } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  BrandUseChannelSchema,
  type BrandAsset,
  type BrandRequest,
  type BrandRequestCreate,
} from "@melp/contracts/draft";
import { Sheet } from "../../components/corbel/components/sheet";
import type { ApiResult } from "../../lib/api/result";
import { SelectMenu } from "../form/select-menu";
import { failureKey, type FailureKey } from "./brand-model";
import { Problem } from "./brand-parts";
import {
  FIELD_ORDER,
  emptyRequest,
  toRequest,
  validate,
  type FieldError,
  type FieldName,
  type RequestErrors,
  type RequestValues,
} from "./request-fields";

/** What the form opens on: an asset chosen in the library, or a request to revise. */
export type RequestTarget = Readonly<{ assetId: string; revises: BrandRequest | null }>;

type Props = Readonly<{
  /** Where focus goes once the sheet has closed: see useReturnFocus. */
  returnFocusTo?: () => string | false | null;
  /** null: the form is closed. */
  target: RequestTarget | null;
  /** The assets in the library now; only those the API lets this member request are offered. */
  assets: readonly BrandAsset[];
  onSubmit: (request: BrandRequestCreate) => Promise<ApiResult<BrandRequest>>;
  /** The request was recorded; called only while this form is still open on the same target. */
  onSent: (request: BrandRequest) => void;
  /** The session ended or access was withdrawn while sending: the page stops showing the kit. */
  onAccessLost: (failure: FailureKey) => void;
  /** A send met a conflict: the caller reads the list again; the form stays open with what was typed. */
  onConflict: () => void;
  /** Access ended: the form empties at once instead of keeping what was typed on screen while it slides away. */
  cleared?: boolean;
  onClose: () => void;
}>;

const FORM_ID = "brand-request-form";
const fieldId = (name: FieldName) => `brand-request-${name}`;

function initialValues(target: RequestTarget): RequestValues {
  const r = target.revises;
  if (r === null) return emptyRequest(target.assetId);
  return { assetId: r.assetId, channel: r.channel, description: r.description, publishOn: r.publishOn ?? "" };
}

/** Ask to use an asset: which asset, where, and how. A failure keeps what was typed. */
export function RequestForm({
  returnFocusTo,
  target,
  assets,
  onSubmit,
  onSent,
  onAccessLost,
  onConflict,
  onClose,
  cleared = false,
}: Props) {
  const t = useTranslations("Brand");
  const tCommon = useTranslations("Common");
  const [opened, setOpened] = useState<RequestTarget | null>(target);
  const [values, setValues] = useState<RequestValues>(() => (target === null ? emptyRequest() : initialValues(target)));
  const [errors, setErrors] = useState<RequestErrors>({});
  const [busy, setBusy] = useState(false);
  /* set at once when a send starts (state lags a render), so no close path slips past while it is in flight */
  const sending = useRef(false);
  const [failure, setFailure] = useState<FailureKey | null>(null);
  /* a newly opened form starts from its target; the last one stays on screen while the sheet slides away */
  if (target !== opened) {
    setOpened(target);
    if (target !== null) {
      setValues(initialValues(target));
      setErrors({});
      setFailure(null);
      setBusy(false);
    }
  }
  /* the target a send started from: an answer that arrives after the form closed or reopened is dropped */
  const current = useRef(target);
  useEffect(() => {
    current.current = target;
  }, [target]);

  const revising = opened?.revises ?? null;
  // a revision is about its own asset only, under the name it was requested by (it may have left the library since)
  const assetOptions =
    revising === null
      ? assets.filter((a) => a.canRequest).map((a) => ({ value: a.id, label: a.name }))
      : [{ value: revising.assetId, label: revising.assetName }];
  const channelOptions = BrandUseChannelSchema.options.map((c) => ({ value: c, label: t(`channel_${c}`) }));

  const set = (name: FieldName, value: string) => {
    if (busy) return;
    setValues((v) => ({ ...v, [name]: value }));
    if (errors[name]) setErrors((e) => ({ ...e, [name]: undefined }));
  };

  const close = () => {
    // waits while sending, so the answer (the new request, or why it failed) is shown with what was typed
    if (!busy && !sending.current) onClose();
  };

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy || target === null) return;
    const found = validate(values, assets, target.revises?.assetId ?? null);
    setErrors(found);
    const first = FIELD_ORDER.find((name) => found[name]);
    if (first) {
      // focus after React commits the error text and aria-invalid, so the field is read with its reason
      requestAnimationFrame(() => document.getElementById(fieldId(first))?.focus());
      return;
    }
    const request = toRequest(values, assets, target.revises);
    if (request === null) return;
    const sentFrom = target;
    setFailure(null);
    setBusy(true);
    sending.current = true;
    const result = await onSubmit(request);
    sending.current = false;
    if (current.current !== sentFrom) return;
    setBusy(false);
    if (result.kind === "ok") {
      onSent(result.data);
      return;
    }
    const failed = failureKey(result);
    if (failed === "failSession" || failed === "failDenied") {
      onAccessLost(failed);
      return;
    }
    setFailure(failed);
    if (failed === "failConflict") onConflict();
  };

  const errorCount = Object.values(errors).filter(Boolean).length;
  const title = opened?.revises ? t("reviseTitle") : t("requestTitle");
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
      open={target !== null}
      onClose={close}
      returnFocusTo={returnFocusTo}
      title={title}
      closeLabel={tCommon("close")}
      footer={cleared ? undefined : footer}
    >
      {!cleared && (
        <form
          id={FORM_ID}
          onSubmit={(e) => void submit(e)}
          noValidate
          className="grid gap-4.5"
          aria-describedby="brand-request-intro"
        >
          <p id="brand-request-intro" className="cb-muted text-[13px] leading-relaxed">
            {opened?.revises ? t("reviseIntro", { ref: opened.revises.reference }) : t("requestIntro")}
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
          <Field name="assetId" label={t("field_asset")} error={errors.assetId}>
            {(common) => (
              <SelectMenu
                {...common}
                options={assetOptions}
                value={values.assetId}
                placeholder={t("choose")}
                busy={busy}
                onChange={(v) => set("assetId", v)}
              />
            )}
          </Field>
          <Field name="channel" label={t("field_channel")} error={errors.channel}>
            {(common) => (
              <SelectMenu
                {...common}
                options={channelOptions}
                value={values.channel}
                placeholder={t("choose")}
                busy={busy}
                onChange={(v) => set("channel", v)}
              />
            )}
          </Field>
          {values.channel === "paid_ads" && (
            <p className="m-alert text-[12.5px]" data-tone="info">
              <Megaphone size={16} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none" />
              <span>{t("adsNotice")}</span>
            </p>
          )}
          <Field
            name="description"
            label={t("field_description")}
            hint={t("descriptionHint")}
            error={errors.description}
          >
            {(common) => (
              <textarea
                id={common.id}
                name="description"
                className="m-input h-auto min-h-28 py-3"
                dir="auto"
                required
                readOnly={busy}
                aria-invalid={common.invalid || undefined}
                aria-describedby={common.describedBy}
                value={values.description}
                onChange={(e) => set("description", e.target.value)}
              />
            )}
          </Field>
          <Field name="publishOn" label={t("field_publishOn")} optional error={errors.publishOn}>
            {(common) => (
              <input
                id={common.id}
                name="publishOn"
                type="date"
                className="m-input"
                readOnly={busy}
                aria-invalid={common.invalid || undefined}
                aria-describedby={common.describedBy}
                value={values.publishOn}
                onChange={(e) => set("publishOn", e.target.value)}
              />
            )}
          </Field>
          {failure && <Problem failure={failure === "failConflict" ? "failConflictForm" : failure} kept="keptValues" />}
        </form>
      )}
    </Sheet>
  );
}

type Common = Readonly<{ id: string; invalid: boolean; describedBy: string | undefined; required: boolean }>;

/** A labelled field with its hint and error; the control comes from the caller, wired to both. */
function Field({
  name,
  label,
  hint,
  optional = false,
  error,
  children,
}: Readonly<{
  name: FieldName;
  label: string;
  hint?: string;
  optional?: boolean;
  error: FieldError | undefined;
  children: (common: Common) => ReactNode;
}>) {
  const t = useTranslations("Brand");
  const id = fieldId(name);
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
    .filter((part) => part !== null)
    .join(" ");
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
        {optional && <span className="cb-faint font-normal"> {t("optional")}</span>}
      </label>
      {hint && (
        <span id={`${id}-hint`} className="cb-faint text-[12px]">
          {hint}
        </span>
      )}
      {children({
        id,
        invalid: Boolean(error),
        describedBy: described === "" ? undefined : described,
        required: !optional,
      })}
      {error && (
        <span id={`${id}-error`} className="text-[12px] font-semibold text-(--m-red-700)">
          {t(`error_${error}`)}
        </span>
      )}
    </div>
  );
}
