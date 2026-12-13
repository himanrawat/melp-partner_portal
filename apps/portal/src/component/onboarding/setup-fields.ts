import {
  AgreementAcceptanceSchema,
  PayoutDetailsSchema,
  type AgreementAcceptance,
  type ApplicationAnswers,
  type PayoutDetails,
} from "@melp/contracts";
import type { z } from "zod";

export type FormValues<K extends string> = Readonly<Record<K, string>>;
export type FormErrors<K extends string> = Readonly<Partial<Record<K, "required" | "invalid">>>;

export const AGREEMENT_KEYS = ["legalName", "address", "city", "postalCode", "signerName", "signerTitle"] as const;
export type AgreementKey = (typeof AGREEMENT_KEYS)[number];
export const PAYOUT_KEYS = ["holder", "taxId", "account", "bankCode"] as const;
export type PayoutKey = (typeof PAYOUT_KEYS)[number];

/** Each field checked against the contract's own schema for it. */
function validate<K extends string>(
  keys: readonly K[],
  values: FormValues<K>,
  shape: Readonly<Record<K, z.ZodType>>,
): FormErrors<K> {
  const errors: Partial<Record<K, "required" | "invalid">> = {};
  for (const key of keys) {
    const value = values[key].trim();
    if (value === "") errors[key] = "required";
    else if (!shape[key].safeParse(value).success) errors[key] = "invalid";
  }
  return errors;
}

export const validateAgreement = (values: FormValues<AgreementKey>) =>
  validate(AGREEMENT_KEYS, values, AgreementAcceptanceSchema.shape);
export const validatePayout = (values: FormValues<PayoutKey>) =>
  validate(PAYOUT_KEYS, values, PayoutDetailsSchema.shape);

/**
 * The agreement's fields, filled from the approved application: the company
 * as legal name and the applicant as signer. Only the registered address is
 * new; everything stays editable.
 */
export function agreementPrefill(answers: ApplicationAnswers | null): FormValues<AgreementKey> {
  const signer = answers ? `${answers.contact.firstName} ${answers.contact.lastName}`.trim() : "";
  return {
    legalName: answers?.company.companyName ?? "",
    address: "",
    city: "",
    postalCode: "",
    signerName: signer,
    signerTitle: answers?.contact.jobTitle ?? "",
  };
}

export function toAcceptance(values: FormValues<AgreementKey>, version: string): AgreementAcceptance {
  return {
    version,
    legalName: values.legalName.trim(),
    address: values.address.trim(),
    city: values.city.trim(),
    postalCode: values.postalCode.trim(),
    signerName: values.signerName.trim(),
    signerTitle: values.signerTitle.trim(),
    accepted: true,
  };
}

/** Payout fields, with the account holder filled from the agreement's legal name. */
export function payoutPrefill(holder: string): FormValues<PayoutKey> {
  return { holder, taxId: "", account: "", bankCode: "" };
}

export function toPayoutDetails(values: FormValues<PayoutKey>): PayoutDetails {
  return {
    holder: values.holder.trim(),
    taxId: values.taxId.trim(),
    account: values.account.trim(),
    bankCode: values.bankCode.trim(),
  };
}
