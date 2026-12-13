"use client";

import { useRef, useState, type SubmitEvent } from "react";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { PASSWORD_MAX, PASSWORD_MIN } from "@melp/contracts";
import { useRouter } from "../../i18n/navigation";
import { PUBLIC_API_URL } from "../../lib/api/client";
import { changePasswordOutcome, postAuth, type ChangePasswordOutcome } from "../../lib/auth-outcome";
import { readFormText } from "../../lib/form-data";

type Problem = Exclude<ChangePasswordOutcome, "ok" | "signed-out"> | "mismatch";

const PROBLEM_MESSAGE = {
  "wrong-password": "wrongPassword",
  invalid: "invalid",
  mismatch: "mismatch",
  "rate-limited": "rateLimited",
  unavailable: "unavailable",
} as const satisfies Record<Problem, string>;

const PROBLEM_ID = "change-password-problem";
const HINT_ID = "change-password-hint";

/** Which field a problem points at, for aria-invalid and aria-describedby. */
function problemField(problem: Problem | null): "current" | "new" | null {
  if (problem === "wrong-password") return "current";
  if (problem === "invalid" || problem === "mismatch") return "new";
  return null;
}

function describedBy(flagged: boolean, base?: string): string | undefined {
  const ids = [base, flagged ? PROBLEM_ID : undefined].filter(Boolean);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

/** Replaces the temporary password Melp issued (POST /me/password), then opens the workspace. */
export function ChangePasswordForm() {
  const t = useTranslations("Access");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  /* synchronous guard against a double submit */
  const inFlight = useRef(false);

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inFlight.current) return;
    const form = new FormData(e.currentTarget);
    const newPassword = readFormText(form, "newPassword");
    if (newPassword !== readFormText(form, "confirmPassword")) {
      setProblem("mismatch");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setProblem(null);
    const outcome = changePasswordOutcome(
      await postAuth(`${PUBLIC_API_URL}/me/password`, {
        currentPassword: readFormText(form, "currentPassword"),
        newPassword,
      }),
    );
    if (outcome === "ok") {
      /* stays busy: the page is navigating away */
      router.replace("/home");
      router.refresh();
      return;
    }
    if (outcome === "signed-out") {
      router.replace({ pathname: "/sign-in", query: { reason: "session-ended" } });
      return;
    }
    inFlight.current = false;
    setBusy(false);
    setProblem(outcome);
  };

  const field = problemField(problem);
  return (
    <form onSubmit={submit} className="grid gap-4">
      {problem && (
        <p role="alert" id={PROBLEM_ID} className="m-alert" data-tone="error">
          <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
          {t(PROBLEM_MESSAGE[problem])}
        </p>
      )}
      <label className="m-label">
        {t("currentPassword")}
        <input
          className="m-input"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          maxLength={PASSWORD_MAX}
          aria-invalid={field === "current" || undefined}
          aria-describedby={describedBy(field === "current")}
        />
      </label>
      <label className="m-label">
        {t("newPassword")}
        <input
          className="m-input"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={PASSWORD_MIN}
          maxLength={PASSWORD_MAX}
          aria-invalid={field === "new" || undefined}
          aria-describedby={describedBy(field === "new", HINT_ID)}
        />
        <span id={HINT_ID} className="m-muted text-[12.5px] font-medium">
          {t("passwordHint", { min: PASSWORD_MIN })}
        </span>
      </label>
      <label className="m-label">
        {t("confirmPassword")}
        <input
          className="m-input"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={PASSWORD_MIN}
          maxLength={PASSWORD_MAX}
          aria-invalid={problem === "mismatch" || undefined}
          aria-describedby={describedBy(problem === "mismatch")}
        />
      </label>
      <button type="submit" disabled={busy} aria-busy={busy} className="m-btn m-btn-primary h-11">
        {busy ? t("submitting") : t("submit")}
      </button>
    </form>
  );
}
