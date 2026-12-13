"use client";

import { useRef, useState, type SubmitEvent } from "react";
import { useTranslations } from "next-intl";
import type { OnboardingResponse, PayoutState } from "@melp/contracts";
import { useDateFormat } from "../format/use-date-format";
import { onboardingApi, failureKey, type FailureKey, type OnboardingApi } from "../onboarding/onboarding-api";
import { Problem } from "../onboarding/onboarding-parts";
import { PayoutFields } from "../onboarding/payout-fields";
import {
  PAYOUT_KEYS,
  payoutPrefill,
  toPayoutDetails,
  validatePayout,
  type FormErrors,
  type FormValues,
  type PayoutKey,
} from "../onboarding/setup-fields";
import { StatePanel } from "../state/state-panel";
import { Section } from "./earnings-parts";

/** The card's anchor on Settings → Payouts, which Home's payout reminder links to (nav.ts PAYOUT_DETAILS_HREF). */
const CARD_ID = "payout-details";
const HEADING_ID = "earnings-payout-details-title";
const FORM_ID = "payout-details-form";

type Sent = Extract<PayoutState, { status: "in_review" | "verified" | "rejected" }>;

/**
 * Where commission is paid (ADR 0013), for admins and finance members: the
 * status of the details Melp verifies, and the form to send them, put off
 * during onboarding with "Add later" or to replace rejected ones. Sent
 * numbers come back masked to their last characters.
 */
export function PayoutDetailsCard({
  initial,
  holder,
  api = onboardingApi,
}: Readonly<{
  initial: PayoutState;
  /** The agreement's legal name, offered as account holder. */
  holder: string;
  api?: OnboardingApi;
}>) {
  const t = useTranslations("Earnings");
  const [payout, setPayout] = useState(initial);
  const [editing, setEditing] = useState(false);
  const saved = (data: OnboardingResponse) => {
    if (data.payout) setPayout(data.payout);
    setEditing(false);
    requestAnimationFrame(() => document.getElementById(HEADING_ID)?.focus());
  };
  const asks = payout.status === "not_started" || payout.status === "deferred" || payout.status === "rejected";
  return (
    <div id={CARD_ID} className="mb-4 scroll-mt-24">
      <Section id={HEADING_ID} title={t("payoutDetailsTitle")} i={0}>
        <div className="grid gap-4 px-5 py-4 max-sm:px-4">
          <PayoutStatus payout={payout} />
          {(asks || editing) && payout.status !== "locked" && (
            <DetailsForm
              holder={sentHolder(payout) ?? holder}
              api={api}
              onSaved={saved}
              onCancel={editing ? () => setEditing(false) : undefined}
            />
          )}
          {!asks && !editing && payout.status !== "locked" && (
            <button type="button" className="m-btn w-fit" onClick={() => setEditing(true)}>
              {t("replaceDetails")}
            </button>
          )}
        </div>
      </Section>
    </div>
  );
}

function sentHolder(payout: PayoutState): string | null {
  return "holder" in payout ? payout.holder : null;
}

/** Where the details stand, in words; never colour alone. */
function PayoutStatus({ payout }: Readonly<{ payout: PayoutState }>) {
  const t = useTranslations("Earnings");
  const fmt = useDateFormat();
  const panel = { layout: "split", size: "compact", headingLevel: 3 } as const;
  switch (payout.status) {
    case "locked":
      return <StatePanel {...panel} kind="locked" title={t("payoutLockedTitle")} description={t("payoutLockedBody")} />;
    case "not_started":
    case "deferred":
      return (
        <StatePanel {...panel} kind="empty" title={t("payoutMissingTitle")} description={t("payoutMissingBody")} />
      );
    case "in_review":
      return (
        <>
          <StatePanel
            {...panel}
            kind="pending"
            title={t("payoutInReviewTitle")}
            description={t("payoutInReview", { date: fmt.day(payout.submittedAt) })}
          />
          <SentDetails payout={payout} />
        </>
      );
    case "verified":
      return (
        <>
          <StatePanel
            {...panel}
            kind="success"
            title={t("payoutVerifiedTitle")}
            description={t("payoutVerified", { date: fmt.day(payout.verifiedAt) })}
          />
          <SentDetails payout={payout} />
        </>
      );
    case "rejected":
      return (
        <>
          <StatePanel
            {...panel}
            kind="locked"
            title={t("payoutRejectedTitle")}
            description={payout.reason}
            detail={t("payoutRejectedOn", { date: fmt.day(payout.rejectedAt) })}
          />
          <SentDetails payout={payout} />
        </>
      );
  }
}

/** The details Melp has, masked as the API sends them. */
function SentDetails({ payout }: Readonly<{ payout: Sent }>) {
  const tOnboarding = useTranslations("Onboarding");
  return (
    <dl className="grid gap-x-6 text-[13px] sm:grid-cols-2">
      {PAYOUT_KEYS.map((key) => (
        <div
          key={key}
          className="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-(--cb-line) py-2"
        >
          <dt className="cb-muted">{tOnboarding(`payout_${key}`)}</dt>
          <dd className="min-w-0 font-semibold" dir="auto">
            {payout[key]}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function DetailsForm({
  holder,
  api,
  onSaved,
  onCancel,
}: Readonly<{
  holder: string;
  api: OnboardingApi;
  onSaved: (data: OnboardingResponse) => void;
  onCancel?: () => void;
}>) {
  const t = useTranslations("Earnings");
  const tOnboarding = useTranslations("Onboarding");
  const [values, setValues] = useState<FormValues<PayoutKey>>(() => payoutPrefill(holder));
  const [errors, setErrors] = useState<FormErrors<PayoutKey>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<FailureKey | null>(null);
  const inFlight = useRef(false);

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found = validatePayout(values);
    setErrors(found);
    const first = PAYOUT_KEYS.find((k) => found[k]);
    if (first !== undefined) {
      document.getElementById(`${FORM_ID}-${first}`)?.focus();
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFailure(null);
    const result = await api.sendPayout(toPayoutDetails(values));
    inFlight.current = false;
    setBusy(false);
    if (result.kind !== "ok") {
      setFailure(failureKey(result));
      return;
    }
    onSaved(result.data);
  };
  const change = (key: PayoutKey, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  return (
    <form id={FORM_ID} onSubmit={submit} noValidate className="grid gap-4">
      <PayoutFields idPrefix={FORM_ID} values={values} errors={errors} onChange={change} />
      <p className="cb-faint text-[12.5px]">{t("payoutPrivacy")}</p>
      {failure && <Problem id={`${FORM_ID}-problem`} failure={failure} />}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy} aria-busy={busy} className="m-btn m-btn-primary">
          {tOnboarding(busy ? "sending" : "savePayout")}
        </button>
        {onCancel && (
          <button type="button" className="m-btn" disabled={busy} onClick={onCancel}>
            {t("cancel")}
          </button>
        )}
      </div>
    </form>
  );
}
