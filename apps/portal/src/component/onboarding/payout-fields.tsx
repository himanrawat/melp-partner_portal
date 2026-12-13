"use client";

import { useTranslations } from "next-intl";
import { TextField } from "./step-frame";
import { PAYOUT_KEYS, type FormErrors, type FormValues, type PayoutKey } from "./setup-fields";

const AUTOCOMPLETE: Readonly<Partial<Record<PayoutKey, string>>> = { holder: "organization" };
const HINTED: ReadonlySet<PayoutKey> = new Set(["taxId", "account", "bankCode"]);

/** The four payout fields, shared by the onboarding modal and Settings → Payouts. */
export function PayoutFields({
  idPrefix,
  values,
  errors,
  onChange,
}: Readonly<{
  idPrefix: string;
  values: FormValues<PayoutKey>;
  errors: FormErrors<PayoutKey>;
  onChange: (key: PayoutKey, value: string) => void;
}>) {
  const t = useTranslations("Onboarding");
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {PAYOUT_KEYS.map((key) => {
        const error = errors[key];
        return (
          <TextField
            key={key}
            id={`${idPrefix}-${key}`}
            label={t(`payout_${key}`)}
            value={values[key]}
            hint={HINTED.has(key) ? t(`payoutHint_${key}`) : undefined}
            error={error && t(error === "required" ? "errorRequired" : "errorInvalid")}
            autoComplete={AUTOCOMPLETE[key]}
            wide={key === "holder"}
            onChange={(v) => onChange(key, v)}
          />
        );
      })}
    </div>
  );
}
