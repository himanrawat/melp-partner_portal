"use client";

import { useState } from "react";
import { Info, KeyRound } from "lucide-react";
import { useTranslations } from "next-intl";

/**
 * Single sign-on buttons, shown for the visual design only. OAuth and SSO are
 * deferred (ADR 0008): a click explains that and points to email and password.
 * When a provider is built, replace its click handler with the real redirect.
 * Size and spacing follow Google's custom-button rules (14px text, 10px after the
 * logo). Before any public release that shows it, set the Google button's label in
 * Google Sans Medium as its branding guidelines require.
 */
const PROVIDERS = ["google", "microsoft", "sso"] as const;
type Provider = (typeof PROVIDERS)[number];

export function SsoOptions({ intent }: Readonly<{ intent: "sign-in" | "sign-up" }>) {
  const t = useTranslations("Sso");
  const [picked, setPicked] = useState<Provider | null>(null);

  return (
    <div className="flex flex-col">
      <p className="m-faint flex items-center gap-3 text-[12.5px] font-semibold" aria-hidden="true">
        <span className="h-px flex-1 bg-[var(--m-line-2)]" />
        {t("divider")}
        <span className="h-px flex-1 bg-[var(--m-line-2)]" />
      </p>
      <fieldset className="mt-3 grid min-w-0 gap-2">
        <legend className="sr-only">{t(intent === "sign-in" ? "labelSignIn" : "labelSignUp")}</legend>
        {PROVIDERS.map((p) => (
          <button key={p} type="button" className="m-btn h-11 w-full gap-2.5 text-[14px]" onClick={() => setPicked(p)}>
            <ProviderMark provider={p} />
            {t(p)}
          </button>
        ))}
      </fieldset>
      {/* always rendered, so screen readers announce the message when it appears */}
      <output className="mt-3 block empty:mt-0">
        {picked && (
          <span className="m-alert" data-tone="info">
            <Info size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-[var(--m-blue)]" />
            {t(intent === "sign-in" ? "notAvailableSignIn" : "notAvailableSignUp", { provider: t(`${picked}Name`) })}
          </span>
        )}
      </output>
    </div>
  );
}

/**
 * Provider marks, unaltered from the providers' published assets in public/brand/providers:
 * Google's standard G (Google Identity sign-in assets, cropped to the G) and Microsoft's
 * symbol (Microsoft identity platform branding guidelines).
 */
function ProviderMark({ provider }: Readonly<{ provider: Provider }>) {
  if (provider === "sso") return <KeyRound size={18} strokeWidth={1.6} aria-hidden="true" />;
  const src = provider === "google" ? "/brand/providers/google-g.svg" : "/brand/providers/microsoft.svg";
  /* eslint-disable-next-line @next/next/no-img-element -- provider mark, shown exactly as supplied */
  return <img src={src} alt="" width={18} height={18} className="h-[18px] w-[18px]" />;
}
