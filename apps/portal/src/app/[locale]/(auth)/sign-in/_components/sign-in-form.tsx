"use client";

import { useRef, useState, type SubmitEvent } from "react";
import { CircleAlert, Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "../../../../../i18n/navigation";
import { readFormText } from "../../../../../lib/form-data";
import { PUBLIC_API_URL } from "../../../../../lib/api/client";
import { SsoOptions } from "../../_components/sso-options";
import { postAuth, signInOutcome, type SignInOutcome } from "../../../../../lib/auth-outcome";

const PROBLEM_MESSAGE = {
  "wrong-credentials": "wrongCredentials",
  closed: "closed",
  "rate-limited": "rateLimited",
  unavailable: "unavailable",
} as const satisfies Record<Exclude<SignInOutcome, "ok">, string>;

export function SignInForm({ sessionEnded }: Readonly<{ sessionEnded: boolean }>) {
  const t = useTranslations("SignIn");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Exclude<SignInOutcome, "ok"> | null>(null);
  /* synchronous guard: a second submit before the first resolves would create a second session */
  const inFlight = useRef(false);

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setProblem(null);
    const outcome = signInOutcome(
      await postAuth(`${PUBLIC_API_URL}/api/auth/sign-in/email`, {
        email: readFormText(form, "email"),
        password: readFormText(form, "password"),
      }),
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

  const invalidCredentials = problem === "wrong-credentials";

  return (
    <form onSubmit={submit} className="grid gap-4">
      {sessionEnded && !problem && (
        <output className="m-alert" data-tone="info">
          <Info size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-blue)" />
          {t("sessionEnded")}
        </output>
      )}
      {problem && (
        <p role="alert" id="sign-in-problem" className="m-alert" data-tone="error">
          <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
          {t(PROBLEM_MESSAGE[problem])}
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
          aria-invalid={invalidCredentials || undefined}
          aria-describedby={invalidCredentials ? "sign-in-problem" : undefined}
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
          aria-invalid={invalidCredentials || undefined}
          aria-describedby={invalidCredentials ? "sign-in-problem" : undefined}
        />
      </label>
      <button type="submit" disabled={busy} aria-busy={busy} className="m-btn m-btn-primary h-11">
        {busy ? t("submitting") : t("submit")}
      </button>
      <SsoOptions intent="sign-in" />
      <p className="m-muted text-center text-[13.5px]">
        {t("noAccount")}{" "}
        <Link href="/sign-up" className="font-semibold text-(--m-text) underline underline-offset-2">
          {t("createAccount")}
        </Link>
      </p>
    </form>
  );
}
