"use client";

import { useRef, useState, type SubmitEvent } from "react";
import { CircleAlert, LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import type { OnboardingResponse, PartnerTrack } from "@melp/contracts/draft";
import {
  SCREENS,
  SCREEN_SECTIONS,
  fieldsFor,
  sectionOf,
  toAnswers,
  validateScreen,
  type FieldDef,
  type FieldErrors,
  type ScreenId,
  type Section,
  type Values,
} from "./application-fields";
import { regionFromLanguages } from "./country-region";
import { useMounted } from "../../components/shared/hooks";
import { failureKey, type FailureKey, type OnboardingApi } from "./onboarding-api";
import { Problem } from "./onboarding-parts";
import { useOptionLabel } from "./option-label";
import { StepFrame } from "./step-frame";
import { SelectMenu } from "../form/select-menu";
import { ChoiceGroup } from "../form/choice-group";

type Props = Readonly<{
  tracks: readonly PartnerTrack[];
  initial: Values;
  api: OnboardingApi;
  /** Runs once the application is sent, with the API's new record. */
  onSent: (data: OnboardingResponse) => void;
  /**
   * "Save and sign out": the answers on the page are saved first, and
   * `onLeave` runs only if that save went through.
   */
  leave: Readonly<{ label: string; onLeave: () => Promise<void> }>;
  /** Id of the step's heading, which labels the onboarding dialog. */
  titleId: string;
  /** Fields shown but not editable, e.g. the work email taken from sign-up. */
  locked?: readonly string[];
}>;

const FORM_ID = "application";
const fieldId = (section: Section, key: string) => `${FORM_ID}-${section}-${key}`;

/**
 * The partner application in two screens (ADR 0013): you and your company,
 * then the partnership with a summary of the first screen. Answers known from
 * sign-up are filled in; Continue checks the screen and saves progress; a
 * failed save or submission keeps every answer on the page.
 */
export function ApplicationForm({ tracks, initial, api, onSent, leave, titleId, locked = [] }: Props) {
  const t = useTranslations("Onboarding");
  const [screen, setScreen] = useState<ScreenId>("about");
  const [stored, setValues] = useState<Values>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<FailureKey | null>(null);
  const [saveNotice, setSaveNotice] = useState<"saved" | "notSaved" | null>(null);
  const [leaving, setLeaving] = useState(false);
  const inFlight = useRef(false);
  /** Progress saves, one after another; submission waits for all of them, so no save can land after it or out of order. */
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  /** Counts edits, so a save's notice is shown only if nothing was typed since that draft was sent. */
  const revision = useRef(0);
  /** Whether the latest progress save went through. */
  const lastSaveOk = useRef(false);

  // Until the person picks one, the country is suggested from the browser's language settings (read once in the browser, so the server markup matches).
  const mounted = useMounted();
  const values = withRegion(stored, mounted ? regionFromLanguages(navigator.languages) : null);

  const index = SCREENS.indexOf(screen);
  const go = (next: ScreenId) => {
    setScreen(next);
    setErrors({});
    setFailure(null);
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
        lastSaveOk.current = result.kind === "ok";
        if (sentAt === revision.current) setSaveNotice(result.kind === "ok" ? "saved" : "notSaved");
      });
  };

  /** Saves what is on the page, then leaves; if the save fails the person stays, and the status line says so. */
  const leaveNow = async () => {
    setLeaving(true);
    saveProgress();
    await saveQueue.current;
    if (lastSaveOk.current) {
      await leave.onLeave();
      return;
    }
    setLeaving(false);
  };

  const next = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found = validateScreen(screen, values);
    const first = Object.keys(found).at(0);
    if (first !== undefined) {
      setErrors(found);
      document.getElementById(fieldId(sectionOf(screen, first), first))?.focus();
      return;
    }
    if (screen === "partnership") {
      void submit();
      return;
    }
    go("partnership");
    saveProgress();
  };

  const submit = async () => {
    const answers = toAnswers(values);
    if (!answers) {
      go("about");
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
    onSent(result.data);
  };

  const errorCount = Object.keys(errors).length;
  const last = screen === "partnership";
  const leaveButton = (
    <button
      type="button"
      className="m-btn m-btn-quiet"
      onClick={leaveNow}
      disabled={busy || leaving}
      aria-busy={leaving}
    >
      <LogOut size={16} strokeWidth={1.8} aria-hidden="true" />
      {leave.label}
    </button>
  );
  const footer = (
    <>
      {index > 0 && (
        <button type="button" className="m-btn" disabled={busy} onClick={() => go("about")}>
          {t("back")}
        </button>
      )}
      <p role="status" className="cb-faint min-w-0 flex-1 text-[12px]">
        {saveNotice && t(saveNotice === "saved" ? "progressSaved" : "progressNotSaved")}
      </p>
      <button type="submit" disabled={busy} aria-busy={busy} className="m-btn m-btn-primary ms-auto px-6">
        {last ? t(busy ? "submitting" : "submit") : t("continue")}
      </button>
    </>
  );

  return (
    <StepFrame
      key={screen}
      formId={FORM_ID}
      titleId={titleId}
      progress={{ labels: SCREENS.map((s) => t(`screen_${s}`)), current: index }}
      title={t(`screenTitle_${screen}`)}
      intro={t(`screenIntro_${screen}`)}
      leave={leaveButton}
      footer={footer}
      onSubmit={next}
    >
      {errorCount > 0 && (
        <p role="alert" className="m-alert text-[13px]" data-tone="error">
          <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
          {t("fixFields", { count: errorCount })}
        </p>
      )}
      {SCREEN_SECTIONS[screen].map((section) => (
        <StepFields
          key={section}
          section={section}
          values={values}
          errors={errors}
          tracks={tracks}
          locked={locked}
          onChange={setField}
        />
      ))}
      {last && <Summary values={values} onEdit={() => go("about")} disabled={busy} />}
      {failure && <Problem id={`${FORM_ID}-problem`} failure={failure} />}
    </StepFrame>
  );
}

type FieldsProps = Readonly<{
  section: Section;
  values: Values;
  errors: FieldErrors;
  tracks: readonly PartnerTrack[];
  locked: readonly string[];
  onChange: (section: Section, key: string, value: string) => void;
}>;

function StepFields({ section, values, errors, tracks, locked, onChange }: FieldsProps) {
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
          readOnly={locked.includes(field.key)}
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
  readOnly: boolean;
  onChange: (value: string) => void;
}>;

function Field({ section, field, value, error, options, readOnly, onChange }: FieldProps) {
  const t = useTranslations("Onboarding");
  const label = useOptionLabel();
  const id = fieldId(section, field.key);
  const hintKey = readOnly ? "hint_lockedFromSignUp" : HINTS[field.key];
  const described = [hintKey && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  const common = {
    id,
    name: field.key,
    required: !field.optional,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": described,
  } as const;

  const span = field.wide ? "sm:col-span-2" : "";
  const choices = (options ?? []).map((o) => ({ value: o, label: label(field.key, o) }));
  const notes = (
    <>
      {hintKey && (
        <span id={`${id}-hint`} className="cb-faint text-[12px]">
          {t(hintKey)}
        </span>
      )}
      {error && (
        <span id={`${id}-error`} className="text-[12px] font-semibold text-(--m-red-700)">
          {t(errorKey(error, field.type))}
        </span>
      )}
    </>
  );

  if (field.picker) {
    return (
      <div className={`grid min-w-0 content-start gap-1.5 ${span}`}>
        <ChoiceGroup
          id={id}
          name={field.key}
          legend={t(`field_${field.key}`)}
          options={choices}
          value={value}
          look={field.picker}
          invalid={Boolean(error)}
          describedBy={described}
          onChange={onChange}
        />
        {notes}
      </div>
    );
  }

  return (
    <div className={`grid min-w-0 content-start gap-1.5 ${span}`}>
      <label htmlFor={id} className="text-[13px] font-semibold">
        {t(`field_${field.key}`)}
      </label>
      {field.type === "select" && (
        <SelectMenu
          id={id}
          name={field.key}
          options={choices}
          value={value}
          placeholder={t("choose")}
          required
          invalid={Boolean(error)}
          describedBy={described}
          onChange={onChange}
        />
      )}
      {field.type === "textarea" && (
        <textarea
          {...common}
          className="m-input h-auto min-h-28 py-3"
          dir="auto"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {field.type !== "select" && field.type !== "textarea" && (
        <input
          {...common}
          type={field.type}
          autoComplete={field.autoComplete}
          dir="auto"
          value={value}
          readOnly={readOnly}
          className={readOnly ? "m-input bg-(--m-well) text-(--m-muted)" : "m-input"}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {notes}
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

/** The answers with a suggested country filled in while none is chosen. */
function withRegion(values: Values, region: string | null): Values {
  if (region === null || values.company.countryRegion) return values;
  return { ...values, company: { ...values.company, countryRegion: region } };
}

/**
 * The first screen's answers under the partnership questions, so the person
 * checks everything before sending without a separate review step.
 * `disabled` while the answers are being submitted.
 */
function Summary({ values, onEdit, disabled }: Readonly<{ values: Values; onEdit: () => void; disabled: boolean }>) {
  const t = useTranslations("Onboarding");
  const label = useOptionLabel();
  return (
    <section aria-labelledby={`${FORM_ID}-summary`} className="rounded-2xl p-4 shadow-[inset_0_0_0_1px_var(--cb-line)]">
      <header className="mb-1 flex items-center justify-between gap-3">
        <h3 id={`${FORM_ID}-summary`} className="text-[13.5px] font-semibold">
          {t("summaryTitle")}
        </h3>
        <button type="button" disabled={disabled} className="m-btn h-8 px-3.5 text-[12.5px]" onClick={onEdit}>
          {t("editStep", { step: t("screen_about") })}
        </button>
      </header>
      <dl>
        {SCREEN_SECTIONS.about.flatMap((section) =>
          fieldsFor(section, values.partnership.track).map((field) => {
            const raw = values[section][field.key]?.trim() ?? "";
            const shown = field.type === "select" && raw ? label(field.key, raw) : raw;
            return (
              <div
                key={field.key}
                className="grid gap-0.5 border-t border-(--cb-line) py-2 text-[13px] first:border-t-0 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4"
              >
                <dt className="cb-muted">{t(`field_${field.key}`)}</dt>
                <dd className="min-w-0 font-medium wrap-break-word" dir="auto">
                  {shown || <span className="cb-faint">{t("notAnswered")}</span>}
                </dd>
              </div>
            );
          }),
        )}
      </dl>
    </section>
  );
}
