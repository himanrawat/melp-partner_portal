"use client";

import { useRef, useState, type FormEvent } from "react";
import { CircleAlert, Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "../../../../../i18n/navigation";
import { PUBLIC_API_URL } from "../../../../../lib/api/client";
import { SsoOptions } from "../../_components/sso-options";
import { postAuth, signInOutcome, type SignInOutcome } from "../../../../../lib/auth-outcome";

export function SignInForm({ sessionEnded }: { sessionEnded: boolean }) {
  const t = useTranslations("SignIn");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Exclude<SignInOutcome, "ok"> | null>(null);
  /* synchronous guard: a second submit before the first resolves would create a second session */
  const inFlight = useRef(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setProblem(null);
    const outcome = signInOutcome(
      await postAuth(PUBLIC_API_URL, "sign-in/email", { email: String(form.get("email")), password: String(form.get("password")) }),
    );
    if (outcome === "ok") {
      /* stays set: the page is navigating away */
      router.replace("/home");
      router.refresh();
      return;
    }
    inFlight.current = false;
    setBusy(false);
    setProblem(outcome);
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      {sessionEnded && !problem && (
        <p role="status" className="m-alert" data-tone="info">
          <Info size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-[var(--m-blue)]" />
          {t("sessionEnded")}
        </p>
      )}
      {problem && (
        <p role="alert" id="sign-in-problem" className="m-alert" data-tone="error">
          <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-[var(--m-red-700)]" />
          {t(problem === "wrong-credentials" ? "wrongCredentials" : problem === "rate-limited" ? "rateLimited" : "unavailable")}
        </p>
      )}
      <label className="m-label">
        {t("email")}
        <input
          className="m-input"
          name="email"
          type="email"
          autoComplete="email"
          required
          dir="auto"
          aria-invalid={problem === "wrong-credentials" || undefined}
          aria-describedby={problem ? "sign-in-problem" : undefined}
        />
      </label>
      <label className="m-label">
        {t("password")}
        <input
          className="m-input"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={problem === "wrong-credentials" || undefined}
          aria-describedby={problem ? "sign-in-problem" : undefined}
        />
      </label>
      <button type="submit" disabled={busy} aria-busy={busy} className="m-btn m-btn-primary h-11">
        {busy ? t("submitting") : t("submit")}
      </button>
      <SsoOptions intent="sign-in" />
      <p className="m-muted text-center text-[13.5px]">
        {t("noAccount")}{" "}
        <Link href="/sign-up" className="font-semibold text-[var(--m-text)] underline underline-offset-2">
          {t("createAccount")}
        </Link>
      </p>
    </form>
  );
}
