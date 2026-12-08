"use client";

import { useRef, useState, type FormEvent } from "react";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "../../../../../i18n/navigation";
import { PUBLIC_API_URL } from "../../../../../lib/api/client";
import { SsoOptions } from "../../_components/sso-options";
import { postAuth, signUpOutcome, type SignUpOutcome } from "../../../../../lib/auth-outcome";

/** Matches Better Auth's default minimum. */
const MIN_PASSWORD = 8;

/** Creates an account (Better Auth signs the person in); access to a workspace is granted separately. */
export function SignUpForm() {
  const t = useTranslations("SignUp");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<Exclude<SignUpOutcome, "ok"> | null>(null);
  /* synchronous guard against a double submit creating the account twice */
  const inFlight = useRef(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setProblem(null);
    const outcome = signUpOutcome(
      await postAuth(PUBLIC_API_URL, "sign-up/email", {
        name: String(form.get("name")).trim(),
        email: String(form.get("email")).trim(),
        password: String(form.get("password")),
      }),
    );
    setBusy(false);
    if (outcome === "ok") {
      setDone(true);
      return;
    }
    inFlight.current = false;
    setProblem(outcome);
  };

  if (done) {
    return (
      <div className="grid gap-3" role="status">
        <h1 className="text-[28px] font-bold tracking-[-0.03em]">{t("doneTitle")}</h1>
        <p className="m-muted">{t("doneBody")}</p>
        <button
          type="button"
          className="m-btn m-btn-primary h-11"
          onClick={() => {
            router.replace("/home");
            router.refresh();
          }}
        >
          {t("continue")}
        </button>
      </div>
    );
  }

  const MESSAGE = { exists: "exists", invalid: "invalid", "rate-limited": "rateLimited", unavailable: "unavailable" } as const;
  const message = problem ? t(MESSAGE[problem]) : null;
  return (
    <>
      <div className="grid gap-1.5">
        <h1 className="text-[28px] font-bold tracking-[-0.03em]">{t("title")}</h1>
        <p className="m-muted">{t("intro")}</p>
      </div>
      <form onSubmit={submit} className="grid gap-4">
        {message && (
          <p role="alert" id="sign-up-problem" className="m-alert" data-tone="error">
            <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-[var(--m-red-700)]" />
            {message}
          </p>
        )}
        <label className="m-label">
          {t("name")}
          <input className="m-input" name="name" autoComplete="name" required dir="auto" />
        </label>
        <label className="m-label">
          {t("email")}
          <input
            className="m-input"
            name="email"
            type="email"
            autoComplete="email"
            required
            dir="auto"
            aria-invalid={problem === "exists" || problem === "invalid" || undefined}
            aria-describedby={message ? "sign-up-problem" : undefined}
          />
        </label>
        <label className="m-label">
          {t("password")}
          <input
            className="m-input"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD}
            aria-describedby="sign-up-password-hint"
            aria-invalid={problem === "invalid" || undefined}
          />
          <span id="sign-up-password-hint" className="m-muted text-[12.5px] font-medium">
            {t("passwordHint")}
          </span>
        </label>
        <button type="submit" disabled={busy} aria-busy={busy} className="m-btn m-btn-primary h-11">
          {busy ? t("submitting") : t("submit")}
        </button>
        <SsoOptions intent="sign-up" />
        <p className="m-muted text-center text-[13.5px]">
          {t("haveAccount")}{" "}
          <Link href="/sign-in" className="font-semibold text-[var(--m-text)] underline underline-offset-2">
            {t("signIn")}
          </Link>
        </p>
      </form>
    </>
  );
}
