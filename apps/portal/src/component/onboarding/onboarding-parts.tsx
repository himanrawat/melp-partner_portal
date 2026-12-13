"use client";

import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import type { FailureKey } from "./onboarding-api";

/** A failed change: says why, and that what was entered is still here. */
export function Problem({ id, failure }: Readonly<{ id: string; failure: FailureKey }>) {
  const t = useTranslations("Onboarding");
  return (
    <p role="alert" id={id} className="m-alert text-[13px]" data-tone="error">
      <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
      <span>
        {t(failure)} {t("keptProgress")}
      </span>
    </p>
  );
}
