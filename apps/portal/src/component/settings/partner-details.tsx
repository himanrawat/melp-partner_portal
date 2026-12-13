"use client";

import { ArrowUpRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { AgreementState, ApplicationAnswers } from "@melp/contracts";
import { SetCard } from "../../components/corbel/settings/form-controls";
import { useDateFormat } from "../format/use-date-format";
import { useOptionLabel } from "../onboarding/option-label";
import { ReadOnlyField } from "./read-only-field";

/** The company as the application gave it (ADR 0013), read-only: Melp holds the record. */
export function CompanyDetailsCard({ i, answers }: Readonly<{ i: number; answers: ApplicationAnswers }>) {
  const t = useTranslations("Settings");
  const tOnboarding = useTranslations("Onboarding");
  const label = useOptionLabel();
  const { company, partnership } = answers;
  return (
    <SetCard i={i} title={t("companyDetails")} sub={t("companyDetailsSub")}>
      <dl className="grid gap-3.5 sm:grid-cols-2">
        <ReadOnlyField label={tOnboarding("field_companyName")}>{company.companyName}</ReadOnlyField>
        <ReadOnlyField label={tOnboarding("field_companyWebsite")} ltr>
          {company.companyWebsite}
        </ReadOnlyField>
        <ReadOnlyField label={tOnboarding("field_countryRegion")}>
          {label("countryRegion", company.countryRegion)}
        </ReadOnlyField>
        <ReadOnlyField label={tOnboarding("field_companyVertical")}>
          {label("companyVertical", company.companyVertical)}
        </ReadOnlyField>
        <ReadOnlyField label={tOnboarding("field_companySize")}>
          {label("companySize", company.companySize)}
        </ReadOnlyField>
        <ReadOnlyField label={tOnboarding("field_track")}>{label("track", partnership.track)}</ReadOnlyField>
      </dl>
      <p className="cb-faint text-[12px]">{t("companyDetailsHint")}</p>
    </SetCard>
  );
}

/** The accepted partner agreement: who accepted which version for which company, and when. */
export function AgreementCard({
  i,
  agreement,
}: Readonly<{ i: number; agreement: Extract<AgreementState, { status: "accepted" }> }>) {
  const t = useTranslations("Settings");
  const tOnboarding = useTranslations("Onboarding");
  const fmt = useDateFormat();
  const address = [agreement.address, agreement.city, agreement.postalCode].join(", ");
  const document = agreement.documentUrl && (
    <a href={agreement.documentUrl} target="_blank" rel="noreferrer" className="m-btn">
      {tOnboarding("readAgreement", { version: agreement.version })}
      <ArrowUpRight size={15} className="rtl:-scale-x-100" aria-hidden="true" />
      <span className="sr-only">{tOnboarding("opensNewTab")}</span>
    </a>
  );
  return (
    <SetCard
      i={i}
      title={t("agreement")}
      sub={t("agreementSub", { version: agreement.version })}
      action={document || undefined}
    >
      <dl className="grid gap-3.5 sm:grid-cols-2">
        <ReadOnlyField label={tOnboarding("agreement_legalName")}>{agreement.legalName}</ReadOnlyField>
        <ReadOnlyField label={t("registeredAddress")}>{address}</ReadOnlyField>
        <ReadOnlyField label={t("acceptedBy")}>
          {t("signerWithTitle", { name: agreement.signerName, title: agreement.signerTitle })}
        </ReadOnlyField>
        <ReadOnlyField label={t("acceptedOn")}>
          <time dateTime={agreement.acceptedAt}>{fmt.day(agreement.acceptedAt)}</time>
        </ReadOnlyField>
      </dl>
    </SetCard>
  );
}
