"use client";

import { useRef, useState, type SubmitEvent } from "react";
import { Check, CircleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { OnboardingResponse, PartnerTrack } from "@melp/contracts/draft";
import { FIELDS, STEPS, fieldsFor, sizeBounds, toAnswers, validateSection, type FieldDef, type FieldErrors, type Section, type StepId, type Values } from "./application-fields";
import { failureKey, type FailureKey, type OnboardingApi } from "./onboarding-api";
import { Problem, focusStageHeading } from "./onboarding-parts";
import { SelectMenu } from "../form/select-menu";

type Props = Readonly<{
  tracks: readonly PartnerTrack[];
  initial: Values;
  api: OnboardingApi;
  /** The main action of the page is here: submit uses the red primary button. */
  primary: boolean;
  onSaved: (data: OnboardingResponse) => void;
}>;

const FORM_ID = "application";
const fieldId = (section: Section, key: string) => `${FORM_ID}-${section}-${key}`;

/**
 * The existing melp.us 4-step application (Contact, Company, Partnership,
 * Review). Continue checks the step and saves progress; a failed save or
 * submission keeps every answer on the page.
 */
export function ApplicationForm({ tracks, initial, api, primary, onSaved }: Props) {
  const t = useTranslations("Onboarding");
  const [step, setStep] = useState<StepId>("contact");
  const [values, setValues] = useState<Values>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<FailureKey | null>(null);
  const [saveNotice, setSaveNotice] = useState<"saved" | "notSaved" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const inFlight = useRef(false);
  /** Progress saves, one after another; submission waits for all of them, so no save can land after it or out of order. */
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  /** Counts edits, so a save's notice is shown only if nothing was typed since that draft was sent. */
  const revision = useRef(0);

  const index = STEPS.indexOf(step);
  const go = (next: StepId) => {
    setStep(next);
    setErrors({});
    setFailure(null);
    // move focus to the new step's heading so keyboard and screen-reader users follow
    requestAnimationFrame(() => heading.current?.focus());
  };

  const setField = (section: Section, key: string, value: string) => {
    setValues((v) => ({ ...v, [section]: { ...v[section], [key]: value } }));
    revision.current += 1;
    setSaveNotice(null);
    if (errors[key]) setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== key)));
  };

  const saveProgress = () => {
    const draft = values;
    const sentAt = revision.current;
    saveQueue.current = saveQueue.current
      .then(() => api.saveDraft(draft))
      .then((result) => {
        if (sentAt === revision.current) setSaveNotice(result.kind === "ok" ? "saved" : "notSaved");
      });
  };

  const next = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (step === "review") {
      void submit();
      return;
    }
    const found = validateSection(step, values);
    const first = Object.keys(found).at(0);
    if (first !== undefined) {
      setErrors(found);
      document.getElementById(fieldId(step, first))?.focus();
      return;
    }
    const following = STEPS.at(index + 1);
    if (following) go(following);
    saveProgress();
  };

  const submit = async () => {
    const answers = toAnswers(values);
    if (!answers) {
      const incomplete = STEPS.find((s): s is Section => s !== "review" && Object.keys(validateSection(s, values)).length > 0);
      if (incomplete) go(incomplete);
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFailure(null);
    await saveQueue.current;
    const result = await api.submitApplication(answers);
    setBusy(false);
    inFlight.current = false;
    if (result.kind !== "ok") {
      setFailure(failureKey(result));
      return;
    }
    onSaved(result.data);
    // the form is replaced by what was sent: keyboard and screen-reader users continue at the approval gate
    focusStageHeading("approval");
  };

  const errorCount = Object.keys(errors).length;
  const action = step === "review" ? t(busy ? "submitting" : "submit") : t("continue");

  return (
    <form id={FORM_ID} onSubmit={next} noValidate className="grid gap-5">
      <StepList current={index} />
      <div className="grid gap-1">
        {/* tabIndex -1: focus is moved here programmatically on each step change; it is not a tab stop */}
        <h3 ref={heading} tabIndex={-1} className="text-[15px] font-semibold">
          {t("stepOf", { n: index + 1, total: STEPS.length, step: t(`step_${step}`) })}
        </h3>
        <p className="cb-muted text-[12.5px]">{t(step === "review" ? "reviewIntro" : "allRequired")}</p>
      </div>

      {errorCount > 0 && (
        <p role="alert" className="m-alert text-[13px]" data-tone="error">
          <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
          {t("fixFields", { count: errorCount })}
        </p>
      )}

      {step === "review"
        ? <Review values={values} onEdit={go} disabled={busy} />
        : <StepFields section={step} values={values} errors={errors} tracks={tracks} onChange={setField} />}

      {failure && <Problem id={`${FORM_ID}-problem`} failure={failure} />}

      <div className="flex flex-wrap items-center gap-3">
        {index > 0 && (
          <button type="button" className="m-btn" disabled={busy} onClick={() => go(STEPS.at(index - 1) ?? "contact")}>{t("back")}</button>
        )}
        <button type="submit" disabled={busy} aria-busy={busy} className={`m-btn ${primary ? "m-btn-primary" : "m-btn-ink"}`}>{action}</button>
        <p role="status" className="cb-faint text-[12px]">{saveNotice && t(saveNotice === "saved" ? "progressSaved" : "progressNotSaved")}</p>
      </div>
    </form>
  );
}

function StepList({ current }: Readonly<{ current: number }>) {
  const t = useTranslations("Onboarding");
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label={t("stepsLabel")}>
      {STEPS.map((id, n) => {
        const done = n < current;
        const here = n === current;
        return (
          <li key={id} aria-current={here ? "step" : undefined} className="grid gap-1.5">
            <span className={`h-1 rounded-full ${done || here ? "bg-(--cb-pill)" : "bg-(--cb-line-2)"}`} aria-hidden="true" />
            <span className={`flex items-center gap-1 text-[12px] font-semibold ${here ? "" : "cb-faint"}`}>
              {done && <Check size={13} strokeWidth={2.2} aria-hidden="true" />}
              {t(`step_${id}`)}
              {done && <span className="sr-only">{t("stepDone")}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

type FieldsProps = Readonly<{
  section: Section;
  values: Values;
  errors: FieldErrors;
  tracks: readonly PartnerTrack[];
  onChange: (section: Section, key: string, value: string) => void;
}>;

function StepFields({ section, values, errors, tracks, onChange }: FieldsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fieldsFor(section, values.partnership.track).map((field) => (
        <Field
          key={field.key}
          section={section}
          field={field}
          value={values[section][field.key] ?? ""}
          error={errors[field.key]}
          options={field.key === "track" ? tracks : field.options}
          onChange={(v) => onChange(section, field.key, v)}
        />
      ))}
    </div>
  );
}

type FieldProps = Readonly<{
  section: Section;
  field: FieldDef;
  value: string;
  error: FieldErrors[string] | undefined;
  options: readonly string[] | undefined;
  onChange: (value: string) => void;
}>;

function Field({ section, field, value, error, options, onChange }: FieldProps) {
  const t = useTranslations("Onboarding");
  const label = useOptionLabel();
  const id = fieldId(section, field.key);
  const hintKey = HINTS[field.key];
  const described = [hintKey && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  const common = {
    id,
    name: field.key,
    required: true,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": described,
  } as const;

  return (
    <div className={`grid min-w-0 content-start gap-1.5 ${field.wide ? "sm:col-span-2" : ""}`}>
      <label htmlFor={id} className="text-[13px] font-semibold">{t(`field_${field.key}`)}</label>
      {field.type === "select" && (
        <SelectMenu
          id={id}
          name={field.key}
          options={(options ?? []).map((o) => ({ value: o, label: label(field.key, o) }))}
          value={value}
          placeholder={t("choose")}
          required
          invalid={Boolean(error)}
          describedBy={described}
          onChange={onChange}
        />
      )}
      {field.type === "textarea" && (
        <textarea {...common} className="m-input h-auto min-h-28 py-3" dir="auto" value={value} onChange={(e) => onChange(e.target.value)} />
      )}
      {field.type !== "select" && field.type !== "textarea" && (
        <input
          {...common}
          className="m-input"
          type={field.type}
          autoComplete={field.autoComplete}
          dir="auto"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {hintKey && <span id={`${id}-hint`} className="cb-faint text-[12px]">{t(hintKey)}</span>}
      {error && <span id={`${id}-error`} className="text-[12px] font-semibold text-(--m-red-700)">{t(errorKey(error, field.type))}</span>}
    </div>
  );
}

/** Message for a field error; formats with their own rules get their own message. */
function errorKey(error: NonNullable<FieldErrors[string]>, type: FieldDef["type"]) {
  if (error === "required") return "errorRequired";
  switch (type) {
    case "email":
      return "errorInvalid_email";
    case "tel":
      return "errorInvalid_tel";
    case "url":
      return "errorInvalid_url";
    default:
      return "errorInvalid";
  }
}

const HINTS: Readonly<Record<string, string>> = {
  phone: "hint_phone",
  companyWebsite: "hint_companyWebsite",
  goals: "hint_goals",
};

/** Labels select options in the reader's language. */
function useOptionLabel() {
  const t = useTranslations("Onboarding");
  const tTracks = useTranslations("Tracks");
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale);
  return (field: string, id: string): string => {
    if (field === "track") return tTracks(id);
    if (field === "companySize") {
      const bounds = sizeBounds(id);
      if (!bounds) return id;
      if (bounds.max === null) return t("sizeOrMore", { min: number.format(bounds.min) });
      return t("sizeRange", { min: number.format(bounds.min), max: number.format(bounds.max) });
    }
    return t(`option_${field}.${id}`);
  };
}

/** `disabled` while the answers are being submitted, so what is sent is what stays on screen. */
function Review({ values, onEdit, disabled }: Readonly<{ values: Values; onEdit: (step: StepId) => void; disabled: boolean }>) {
  const t = useTranslations("Onboarding");
  const label = useOptionLabel();
  return (
    <div className="grid gap-4">
      {(Object.keys(FIELDS) as Section[]).map((section) => (
        <section key={section} aria-labelledby={`review-${section}`} className="rounded-2xl p-4 shadow-[inset_0_0_0_1px_var(--cb-line)]">
          <header className="mb-1 flex items-center justify-between gap-3">
            <h4 id={`review-${section}`} className="text-[13.5px] font-semibold">{t(`step_${section}`)}</h4>
            <button type="button" disabled={disabled} className="text-[12.5px] font-semibold underline decoration-(--cb-line-2) underline-offset-[3px]" onClick={() => onEdit(section)}>
              {t("editStep", { step: t(`step_${section}`) })}
            </button>
          </header>
          <dl>
            {fieldsFor(section, values.partnership.track).map((field) => {
              const raw = values[section][field.key]?.trim() ?? "";
              const shown = field.type === "select" && raw ? label(field.key, raw) : raw;
              return (
                <div key={field.key} className="grid gap-0.5 border-t border-(--cb-line) py-2 text-[13px] first:border-t-0 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
                  <dt className="cb-muted">{t(`field_${field.key}`)}</dt>
                  <dd className="min-w-0 whitespace-pre-line wrap-break-word font-medium" dir="auto">{shown || <span className="cb-faint">{t("notAnswered")}</span>}</dd>
                </div>
              );
            })}
          </dl>
        </section>
      ))}
    </div>
  );
}
