"use client";

import { useEffect, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { CircleAlert, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  CountryRegionSchema,
  type QuoteRequest,
  type RequestOptions,
  type RequestPermission,
} from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { SelectMenu } from "../form/select-menu";
import type { FailureKey } from "./quotes-model";
import { StatePanel } from "../state/state-panel";
import { BackButton, ManualPath, Problem, REQUEST_HEADING } from "./quotes-parts";
import {
  emptyLine,
  emptyRequest,
  lineField,
  validate,
  toRequest,
  type FieldError,
  type LineValues,
  type RequestErrors,
  type RequestValues,
} from "./request-fields";

/** What became of a request: the new quote, or why it was not accepted. */
export type RequestOutcome = Readonly<{ kind: "ok"; id: string }> | Readonly<{ kind: "failed"; failure: FailureKey }>;

export type RequestFormProps = Readonly<{
  /** null before backend phase B-6: there is no price book to request from yet. */
  permission: RequestPermission | null;
  onSubmit: (request: QuoteRequest) => Promise<RequestOutcome>;
  /** Opens the new quote; called only while this form is still shown. */
  onRequested: (id: string) => void;
  onCancel: () => void;
  /** The permission is being read again after a denial: submitting waits (the button stays focusable). */
  checking: boolean;
  /** What was typed before, kept by the page while the form is away (a lost session, Back). */
  draft: RequestValues | undefined;
  onDraft: (values: RequestValues) => void;
}>;

const fieldId = (name: string) => `quote-${name.replaceAll(":", "-")}`;

export function RequestForm({ permission, onCancel, ...rest }: RequestFormProps) {
  if (permission === null || !permission.allowed) {
    return <NotAllowed reason={permission === null ? null : permission.reason} onCancel={onCancel} />;
  }
  return <Form options={permission.options} onCancel={onCancel} {...rest} />;
}

function Form({
  options,
  onSubmit,
  onRequested,
  onCancel,
  checking,
  draft,
  onDraft,
}: Readonly<{ options: RequestOptions }> & Omit<RequestFormProps, "permission">) {
  const t = useTranslations("Quotes");
  const tOnb = useTranslations("Onboarding");
  // each new line gets its own key, so removing a line never moves another line's values or errors;
  // a restored draft's keys are kept, so new keys must be unique beyond a count
  const newKey = () => `line-${crypto.randomUUID()}`;
  const [values, setValues] = useState<RequestValues>(
    () => draft ?? emptyRequest(newKey(), options.customers.length > 0),
  );
  useEffect(() => onDraft(values), [onDraft, values]);
  const [errors, setErrors] = useState<RequestErrors>({});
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

  /** Drops the errors of fields that changed, were reset or went away, so the alert counts only what is on screen. */
  const clearErrors = (names: readonly string[]) => {
    if (names.some((name) => errors[name]))
      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !names.includes(k))));
  };
  const set = <K extends keyof RequestValues>(key: K, value: RequestValues[K]) => {
    if (busy) return;
    setValues((v) => ({ ...v, [key]: value }));
    // switching between an assigned customer and a new company swaps the fields shown
    clearErrors(key === "customerKind" ? ["customerKind", "customerId", "company", "country"] : [key]);
  };
  const setLine = (key: string, field: "productId" | "quantity" | "termMonths", value: string) => {
    if (busy) return;
    setValues((v) => ({
      ...v,
      lines: v.lines.map((l) => {
        if (l.key !== key) return l;
        // a new product may not be sold on the term chosen for the old one
        return field === "productId" ? { ...l, productId: value, termMonths: "" } : { ...l, [field]: value };
      }),
    }));
    // a new product also resets the line's term
    clearErrors(
      field === "productId" ? [lineField(key, "productId"), lineField(key, "termMonths")] : [lineField(key, field)],
    );
  };
  const addLine = () => {
    if (busy) return;
    const key = newKey();
    setValues((v) => ({ ...v, lines: [...v.lines, emptyLine(key)] }));
    requestAnimationFrame(() => document.getElementById(fieldId(lineField(key, "productId")))?.focus());
  };
  const removeLine = (key: string) => {
    if (busy) return;
    const index = values.lines.findIndex((l) => l.key === key);
    const rest = values.lines.filter((l) => l.key !== key);
    setValues((v) => ({ ...v, lines: v.lines.filter((l) => l.key !== key) }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith(`line:${key}:`))));
    // focus moves to the line that took its place (or the one before), so it is not lost with the removed button
    const neighbour = rest.at(Math.min(index, rest.length - 1));
    if (neighbour)
      requestAnimationFrame(() => document.getElementById(fieldId(lineField(neighbour.key, "productId")))?.focus());
  };

  /** Every field in the order it appears, for focusing the first one with an error. */
  const order = [
    ...(values.customerKind === "existing" ? ["customerId"] : ["company", "country"]),
    "dealId",
    ...values.lines.flatMap((l) => [
      lineField(l.key, "productId"),
      lineField(l.key, "quantity"),
      lineField(l.key, "termMonths"),
    ]),
    "startOn",
    "note",
  ];

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    // the submit button stays focusable while sending (aria-disabled), so a repeat press is ignored here
    if (busy || checking) return;
    const found = validate(values, options);
    setErrors(found);
    const first = order.find((name) => found[name]);
    if (first) {
      // focus after React commits the error text and aria-invalid, so the field is read with its reason
      requestAnimationFrame(() => document.getElementById(fieldId(first))?.focus());
      return;
    }
    const request = toRequest(values, options);
    if (request === null) return;
    setFailure(null);
    setBusy(true);
    // the URL changes at once on Cancel or Back, before the form unmounts: a later answer must not open the quote
    const sentFrom = window.location.href;
    const outcome = await onSubmit(request);
    if (!shown.current || window.location.href !== sentFrom) return;
    setBusy(false);
    if (outcome.kind === "ok") onRequested(outcome.id);
    else setFailure(outcome.failure);
  };

  const errorCount = Object.keys(errors).length;
  let submitLabel = t("submitRequest");
  if (busy) submitLabel = t("submitting");
  else if (checking) submitLabel = t("checkingPermission");
  /*
   * A restored draft may keep an assigned customer or a deal the API no
   * longer offers: the control that can change it stays, so the
   * "unavailable" error can be fixed (switch to a new company, or No deal).
   */
  const showKind = options.customers.length > 0 || values.customerKind === "existing";
  const showDeal = options.deals.length > 0 || values.dealId !== "";
  const productOptions = options.products.map((p) => ({ value: p.id, label: p.name }));

  return (
    <div className="grid gap-4 max-sm:gap-3">
      <BackButton onBack={onCancel} busy={busy} />
      <Land immediate className="cb-pane grid max-w-4xl gap-5 p-5 sm:p-6" aria-labelledby={REQUEST_HEADING}>
        <header className="grid gap-1">
          {/* tabIndex -1: focus moves here when the form opens; it is not a tab stop */}
          <h2 id={REQUEST_HEADING} tabIndex={-1} className="text-[20px] font-semibold tracking-[-0.02em]">
            {t("requestTitle")}
          </h2>
          <p className="cb-muted max-w-2xl text-[13.5px] leading-relaxed">{t("requestIntro")}</p>
        </header>

        <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-5" aria-describedby="quote-required">
          <p id="quote-required" className="cb-faint text-[12.5px]">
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

          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-3 text-[14px] font-semibold">{t("group_customer")}</legend>
            {showKind && (
              <div role="radiogroup" aria-label={t("customerKind")} className="flex flex-wrap gap-4 sm:col-span-2">
                {(["existing", "new"] as const).map((kind) => (
                  <label key={kind} className="flex cursor-pointer items-center gap-2 text-[13.5px]">
                    <input
                      type="radio"
                      name="customerKind"
                      value={kind}
                      checked={values.customerKind === kind}
                      aria-disabled={busy || undefined}
                      onChange={() => set("customerKind", kind)}
                      className="accent-(--cb-text)"
                    />
                    {t(`customerKind_${kind}`)}
                  </label>
                ))}
              </div>
            )}
            {values.customerKind === "existing" ? (
              <Field name="customerId" label={t("field_customer")} error={errors.customerId}>
                {(common) => (
                  <SelectMenu
                    {...common}
                    options={options.customers.map((c) => ({ value: c.id, label: c.name }))}
                    value={values.customerId}
                    placeholder={t("choose")}
                    busy={busy}
                    onChange={(v) => set("customerId", v)}
                  />
                )}
              </Field>
            ) : (
              <>
                <Field name="company" label={t("field_company")} error={errors.company}>
                  {(common) => (
                    <input
                      id={common.id}
                      name="company"
                      className="m-input"
                      autoComplete="off"
                      dir="auto"
                      required
                      readOnly={busy}
                      aria-invalid={common.invalid || undefined}
                      aria-describedby={common.describedBy}
                      value={values.company}
                      onChange={(e) => set("company", e.target.value)}
                    />
                  )}
                </Field>
                <Field name="country" label={t("field_country")} error={errors.country}>
                  {(common) => (
                    <SelectMenu
                      {...common}
                      options={CountryRegionSchema.options.map((o) => ({
                        value: o,
                        label: tOnb(`option_countryRegion.${o}`),
                      }))}
                      value={values.country}
                      placeholder={t("choose")}
                      busy={busy}
                      onChange={(v) => set("country", v)}
                    />
                  )}
                </Field>
              </>
            )}
            {showDeal && (
              <Field name="dealId" label={t("field_deal")} optional error={errors.dealId}>
                {(common) => (
                  <SelectMenu
                    {...common}
                    required={false}
                    options={[
                      { value: "", label: t("noDeal") },
                      ...options.deals.map((d) => ({ value: d.id, label: d.company })),
                    ]}
                    value={values.dealId}
                    busy={busy}
                    onChange={(v) => set("dealId", v)}
                  />
                )}
              </Field>
            )}
          </fieldset>

          <fieldset className="grid gap-3">
            <legend className="mb-1 text-[14px] font-semibold">{t("group_products")}</legend>
            <p className="cb-muted text-[12.5px]">{t("productsHint")}</p>
            <ol className="grid gap-3">
              {values.lines.map((line, i) => (
                <LineRow
                  key={line.key}
                  line={line}
                  n={i + 1}
                  options={options}
                  productOptions={productOptions}
                  errors={errors}
                  busy={busy}
                  removable={values.lines.length > 1}
                  onChange={(field, value) => setLine(line.key, field, value)}
                  onRemove={() => removeLine(line.key)}
                />
              ))}
            </ol>
            {values.lines.length < options.products.length && (
              <button type="button" className="m-btn w-fit" aria-disabled={busy || undefined} onClick={addLine}>
                <Plus size={14} aria-hidden="true" />
                {t("addLine")}
              </button>
            )}
          </fieldset>

          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-3 text-[14px] font-semibold">{t("group_timing")}</legend>
            <Field name="startOn" label={t("field_startOn")} error={errors.startOn}>
              {(common) => (
                <input
                  id={common.id}
                  name="startOn"
                  type="date"
                  className="m-input"
                  required
                  readOnly={busy}
                  aria-invalid={common.invalid || undefined}
                  aria-describedby={common.describedBy}
                  value={values.startOn}
                  onChange={(e) => set("startOn", e.target.value)}
                />
              )}
            </Field>
            <Field name="note" label={t("field_note")} optional wide error={errors.note}>
              {(common) => (
                <textarea
                  id={common.id}
                  name="note"
                  className="m-input h-auto min-h-24 py-3"
                  dir="auto"
                  readOnly={busy}
                  aria-invalid={common.invalid || undefined}
                  aria-describedby={common.describedBy}
                  value={values.note}
                  onChange={(e) => set("note", e.target.value)}
                />
              )}
            </Field>
          </fieldset>

          {failure && <Problem failure={failure} kept="keptValues" />}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="m-btn m-btn-primary aria-disabled:cursor-progress aria-disabled:opacity-60"
              aria-disabled={busy || checking || undefined}
              aria-busy={busy || checking || undefined}
            >
              {submitLabel}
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

type LineFieldName = "productId" | "quantity" | "termMonths";

function LineRow({
  line,
  n,
  options,
  productOptions,
  errors,
  busy,
  removable,
  onChange,
  onRemove,
}: Readonly<{
  line: LineValues;
  n: number;
  options: RequestOptions;
  productOptions: readonly { value: string; label: string }[];
  errors: RequestErrors;
  busy: boolean;
  removable: boolean;
  onChange: (field: LineFieldName, value: string) => void;
  onRemove: () => void;
}>) {
  const t = useTranslations("Quotes");
  const product = options.products.find((p) => p.id === line.productId);
  const terms = (product?.termsMonths ?? []).map((m) => ({ value: String(m), label: t("termMonths", { count: m }) }));
  const name = (field: LineFieldName) => lineField(line.key, field);
  return (
    <li className="grid gap-3 rounded-2xl p-3.5 shadow-[inset_0_0_0_1px_var(--cb-line)] sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-start">
      <Field name={name("productId")} label={t("field_product", { n })} error={errors[name("productId")]}>
        {(common) => (
          <SelectMenu
            {...common}
            options={productOptions}
            value={line.productId}
            placeholder={t("choose")}
            busy={busy}
            onChange={(v) => onChange("productId", v)}
          />
        )}
      </Field>
      <Field name={name("quantity")} label={t("field_quantity")} error={errors[name("quantity")]}>
        {(common) => (
          <input
            id={common.id}
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            className="m-input"
            required
            readOnly={busy}
            aria-invalid={common.invalid || undefined}
            aria-describedby={common.describedBy}
            value={line.quantity}
            onChange={(e) => onChange("quantity", e.target.value)}
          />
        )}
      </Field>
      <Field name={name("termMonths")} label={t("field_term")} error={errors[name("termMonths")]}>
        {(common) => (
          <SelectMenu
            {...common}
            options={terms}
            value={line.termMonths}
            placeholder={product ? t("choose") : t("chooseProductFirst")}
            busy={busy}
            onChange={(v) => onChange("termMonths", v)}
          />
        )}
      </Field>
      {removable && (
        <button
          type="button"
          className="m-btn m-btn-quiet mt-6 w-fit max-sm:mt-0"
          aria-disabled={busy || undefined}
          aria-label={t("removeLine", { n })}
          onClick={onRemove}
        >
          <Trash2 size={14} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}

type Common = Readonly<{ id: string; invalid: boolean; describedBy: string | undefined; required: boolean }>;

/** A labelled field with its error; the control comes from the caller, wired to the label and error. */
function Field({
  name,
  label,
  optional = false,
  wide = false,
  error,
  children,
}: Readonly<{
  name: string;
  label: string;
  optional?: boolean;
  wide?: boolean;
  error: FieldError | undefined;
  children: (common: Common) => ReactNode;
}>) {
  const t = useTranslations("Quotes");
  const id = fieldId(name);
  const describedBy = error ? `${id}-error` : undefined;
  return (
    <div className={`grid min-w-0 content-start gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
        {optional && <span className="cb-faint font-normal"> {t("optional")}</span>}
      </label>
      {children({ id, invalid: Boolean(error), describedBy, required: !optional })}
      {error && (
        <span id={`${id}-error`} className="text-[12px] font-semibold text-(--m-red-700)">
          {t(`error_${error}`)}
        </span>
      )}
    </div>
  );
}

/** No request form: before B-6 there is no price book to request from, or this person may not request. */
function NotAllowed({
  reason,
  onCancel,
}: Readonly<{ reason: Extract<RequestPermission, { allowed: false }>["reason"] | null; onCancel: () => void }>) {
  const t = useTranslations("Quotes");
  return (
    <div className="grid gap-4 max-sm:gap-3">
      <BackButton onBack={onCancel} />
      <Land immediate className="cb-pane grid gap-6 p-5 sm:p-6" aria-labelledby={REQUEST_HEADING}>
        {/* focus moves to the heading when the view opens; before B-6 nothing is refused, there is just nothing to request from yet */}
        <StatePanel
          kind={reason === null ? "empty" : "noAccess"}
          headingId={REQUEST_HEADING}
          focusableHeading
          title={t("requestUnavailableTitle")}
          description={reason === null ? t("requestNotConnected") : t(`cannot_${reason}`)}
        />
        <ManualPath />
      </Land>
    </div>
  );
}
