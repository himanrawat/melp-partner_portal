"use client";

import { useState, type SubmitEvent } from "react";
import { AddMemberRequestSchema, type AddMemberRequest, type BasicRole } from "@melp/contracts";
import { useTranslations } from "next-intl";
import { Land } from "../../components/corbel/components/land";
import { copyText } from "../affiliates/copy-text";
import { SelectMenu } from "../form/select-menu";
import { StatePanel } from "../state/state-panel";
import { RowAlert } from "./members-card";
import { BASIC_ROLES, type FailureKey } from "./team-model";

type Props = Readonly<{
  busy: boolean;
  failure: FailureKey | null;
  admins: readonly string[];
  /** True when the address is already a member or asks to join. */
  isTaken: (email: string) => boolean;
  /** Resolves to the new member's temporary password, or null when adding failed. */
  onAdd: (request: AddMemberRequest) => Promise<string | null>;
}>;

const FORM_ID = "team-add";
type Field = "name" | "email" | "role";
type FieldError = "nameMissing" | "emailInvalid" | "emailTaken" | "roleMissing";
type Draft = Readonly<{ name: string; email: string; role: BasicRole | "" }>;
const EMPTY_DRAFT: Draft = { name: "", email: "", role: "" };
type Added = Readonly<{ name: string; email: string; temporaryPassword: string }>;

function validate(draft: Draft, isTaken: (email: string) => boolean): Partial<Record<Field, FieldError>> {
  const found: Partial<Record<Field, FieldError>> = {};
  if (!AddMemberRequestSchema.shape.name.safeParse(draft.name).success) found.name = "nameMissing";
  if (!AddMemberRequestSchema.shape.email.safeParse(draft.email).success) found.email = "emailInvalid";
  else if (isTaken(draft.email)) found.email = "emailTaken";
  if (!AddMemberRequestSchema.shape.role.safeParse(draft.role).success) found.role = "roleMissing";
  return found;
}

/**
 * Adds a basic user to the partner account (ADR 0012). Melp sends no email
 * yet, so the temporary password is shown here once for the admin to pass
 * on; the person chooses their own at first sign-in. The form keeps its
 * values when adding fails.
 */
export function AddMemberCard({ busy, failure, admins, isTaken, onAdd }: Props) {
  const t = useTranslations("Team");
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<Partial<Record<Field, FieldError>>>({});
  const [added, setAdded] = useState<Added | null>(null);

  const set = (field: Field, value: string) => setDraft((current) => ({ ...current, [field]: value }));

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    // the button stays focusable while sending (aria-disabled), so a repeat press is ignored here
    if (busy) return;
    const found = validate(draft, isTaken);
    setErrors(found);
    const first = (["name", "email", "role"] as const).find((field) => found[field]);
    // focus after React commits the error text and aria-describedby, so the field is read with its reason
    if (first) {
      requestAnimationFrame(() => document.getElementById(`${FORM_ID}-${first}`)?.focus());
      return;
    }
    const parsed = AddMemberRequestSchema.parse(draft);
    const temporaryPassword = await onAdd(parsed);
    if (temporaryPassword === null) return;
    setAdded({ name: parsed.name, email: parsed.email, temporaryPassword });
    setDraft(EMPTY_DRAFT);
    // the form is replaced by the result: keyboard and screen-reader users continue at its heading
    requestAnimationFrame(() => document.getElementById(`${FORM_ID}-title`)?.focus());
  };

  return (
    <Land i={1} className="cb-pane p-5 max-sm:p-4" aria-labelledby={`${FORM_ID}-title`}>
      {added ? (
        <AddedPanel added={added} onDone={() => setAdded(null)} />
      ) : (
        <>
          <h2 id={`${FORM_ID}-title`} className="text-[17px] font-semibold tracking-[-0.015em]">
            {t("addTitle")}
          </h2>
          <p className="cb-faint mb-3 text-[12.5px]">{t("addBody")}</p>
          <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-3">
            <TextField
              id={`${FORM_ID}-name`}
              label={t("nameLabel")}
              value={draft.name}
              autoComplete="off"
              error={errors.name && t(errors.name)}
              onChange={(v) => set("name", v)}
            />
            <TextField
              id={`${FORM_ID}-email`}
              type="email"
              label={t("emailLabel")}
              value={draft.email}
              autoComplete="off"
              error={errors.email && t(errors.email)}
              onChange={(v) => set("email", v)}
            />
            <RoleField value={draft.role} error={errors.role && t(errors.role)} onChange={(v) => set("role", v)} />
            {failure && <RowAlert id={`${FORM_ID}-problem`} failure={failure} admins={admins} />}
            <div>
              <button
                type="submit"
                className="m-btn m-btn-primary aria-disabled:cursor-progress aria-disabled:opacity-60"
                aria-disabled={busy || undefined}
                aria-busy={busy || undefined}
              >
                {t(busy ? "adding" : "add")}
              </button>
            </div>
          </form>
        </>
      )}
    </Land>
  );
}

type TextFieldProps = Readonly<{
  id: string;
  label: string;
  value: string;
  type?: "text" | "email";
  autoComplete: string;
  error: string | undefined;
  onChange: (value: string) => void;
}>;

function TextField({ id, label, value, type = "text", autoComplete, error, onChange }: TextFieldProps) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
      </label>
      <input
        id={id}
        className="m-input"
        type={type}
        autoComplete={autoComplete}
        dir="auto"
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <span id={`${id}-error`} className="text-[12px] font-semibold text-(--m-red-700)">
          {error}
        </span>
      )}
    </div>
  );
}

function RoleField({
  value,
  error,
  onChange,
}: Readonly<{ value: BasicRole | ""; error: string | undefined; onChange: (role: BasicRole) => void }>) {
  const t = useTranslations("Team");
  const tRoles = useTranslations("Roles");
  const id = `${FORM_ID}-role`;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold">
        {t("roleLabel")}
      </label>
      <SelectMenu
        id={id}
        options={BASIC_ROLES.map((r) => ({ value: r, label: tRoles(r) }))}
        value={value}
        placeholder={t("choose")}
        required
        onChange={onChange}
        invalid={Boolean(error)}
        describedBy={error ? `${id}-error` : `${id}-hint`}
      />
      {error ? (
        <span id={`${id}-error`} className="text-[12px] font-semibold text-(--m-red-700)">
          {error}
        </span>
      ) : (
        <span id={`${id}-hint`} className="cb-faint text-[12px]">
          {t("roleHint")}
        </span>
      )}
    </div>
  );
}

/** The one time the temporary password is shown: copy it, then go back to the form. */
function AddedPanel({ added, onDone }: Readonly<{ added: Added; onDone: () => void }>) {
  const t = useTranslations("Team");
  const [copied, setCopied] = useState<"copied" | "copyFailed" | null>(null);
  const copy = async () => setCopied((await copyText(added.temporaryPassword)) ? "copied" : "copyFailed");
  return (
    <StatePanel
      kind="success"
      size="compact"
      headingLevel={2}
      focusableHeading
      headingId={`${FORM_ID}-title`}
      live
      title={t("addedTitle", { name: added.name })}
      description={<p>{t("addedBody", { email: added.email })}</p>}
      detail={
        <span className="grid justify-items-center gap-1">
          <code
            className="cb-well rounded-xl px-3 py-2 font-mono text-[13px] select-all"
            aria-label={t("temporaryPassword")}
          >
            {added.temporaryPassword}
          </code>
          <span role="status" className="cb-faint text-[12px]">
            {copied && t(copied)}
          </span>
        </span>
      }
      actions={
        <>
          <button type="button" className="m-btn m-btn-ink" onClick={() => void copy()}>
            {t("copyPassword")}
          </button>
          <button type="button" className="m-btn m-btn-quiet" onClick={onDone}>
            {t("addAnother")}
          </button>
        </>
      }
    />
  );
}
