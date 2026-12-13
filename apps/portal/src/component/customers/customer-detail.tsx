"use client";

import { ArrowLeft } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { CustomerDetail, Subscription } from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { Link } from "../../i18n/navigation";
import { useDateFormat } from "../format/use-date-format";
import type { FailureKey } from "./customers-model";
import { DETAIL_HEADING, Fact, ReadProblem, Skeleton, StatusBadge } from "./customers-parts";
import { ScrollRegion } from "../layout/scroll-region";

export function BackButton({ onBack }: Readonly<{ onBack: () => void }>) {
  const t = useTranslations("Customers");
  return (
    <button
      type="button"
      onClick={onBack}
      className="cb-muted inline-flex w-fit items-center gap-1.5 text-[13px] font-semibold hover:text-(--cb-text)"
    >
      <ArrowLeft size={15} aria-hidden="true" className="rtl:-scale-x-100" />
      {t("back")}
    </button>
  );
}

/**
 * A detail still being read: Back and the heading are there at once, so focus
 * moves to the view as soon as it opens rather than waiting for the answer.
 */
export function DetailLoading({ onBack }: Readonly<{ onBack: () => void }>) {
  const t = useTranslations("Customers");
  return (
    <div className="grid gap-4">
      <BackButton onBack={onBack} />
      {/* tabIndex -1: focus moves here when the detail opens; it is not a tab stop */}
      <h2 id={DETAIL_HEADING} tabIndex={-1} className="text-[17px] font-semibold">
        {t("loadingCustomer")}
      </h2>
      <Skeleton />
    </div>
  );
}

/** A customer that could not be read: why, with no customer data, and a way back or to try again. */
export function DetailFailed({
  failure,
  onBack,
  onRetry,
}: Readonly<{ failure: FailureKey; onBack: () => void; onRetry: () => void }>) {
  const t = useTranslations("Customers");
  return (
    <div className="grid max-w-3xl gap-3">
      <BackButton onBack={onBack} />
      {/* tabIndex -1: focus moves here when the failed detail shows; it is not a tab stop */}
      <h2 id={DETAIL_HEADING} tabIndex={-1} className="text-[17px] font-semibold">
        {t("detailFailedTitle")}
      </h2>
      <ReadProblem failure={failure} onRetry={onRetry} />
    </div>
  );
}

/** One customer, read-only: who they are, the partner's contact and their subscriptions. */
export function CustomerDetailView({ customer, onBack }: Readonly<{ customer: CustomerDetail; onBack: () => void }>) {
  const t = useTranslations("Customers");
  const tOnb = useTranslations("Onboarding");
  const fmt = useDateFormat();
  const number = new Intl.NumberFormat(useLocale());
  const none = <span className="cb-faint">{t("notGiven")}</span>;
  return (
    <div className="grid gap-4 max-sm:gap-3">
      <BackButton onBack={onBack} />
      <Land immediate className="cb-pane grid gap-3 p-5 sm:p-6" aria-labelledby={DETAIL_HEADING}>
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid min-w-0 gap-1">
            <p className="cb-faint text-[12px] font-semibold">{t("readOnly")}</p>
            {/* tabIndex -1: focus moves here when the detail opens; it is not a tab stop */}
            <h2 id={DETAIL_HEADING} tabIndex={-1} className="text-[20px] font-semibold tracking-[-0.02em]" dir="auto">
              {customer.name}
            </h2>
          </div>
          <StatusBadge status={customer.status} />
        </header>
        <dl>
          <Fact label={t("field_country")}>{tOnb(`option_countryRegion.${customer.country}`)}</Fact>
          <Fact label={t("colSince")}>{fmt.calendarDay(customer.customerSince)}</Fact>
          <Fact label={t("colRenews")}>{customer.renewsOn === null ? none : fmt.calendarDay(customer.renewsOn)}</Fact>
          <Fact label={t("colUsers")}>{customer.users === null ? none : number.format(customer.users)}</Fact>
          <Fact label={t("field_website")}>{customer.website ?? none}</Fact>
          <Fact label={t("field_contact")}>
            {customer.contact === null ? none : `${customer.contact.name} · ${customer.contact.email}`}
          </Fact>
          <Fact label={t("field_owner")}>{customer.owner ?? none}</Fact>
          <Fact label={t("field_deal")}>
            {customer.dealId === null ? (
              none
            ) : (
              <Link
                href={{ pathname: "/deals", query: { deal: customer.dealId } }}
                className="underline underline-offset-[3px]"
              >
                {t("openDeal")}
              </Link>
            )}
          </Fact>
        </dl>
      </Land>
      <Subscriptions items={customer.subscriptions} />
    </div>
  );
}

function Subscriptions({ items }: Readonly<{ items: readonly Subscription[] }>) {
  const t = useTranslations("Customers");
  const fmt = useDateFormat();
  const number = new Intl.NumberFormat(useLocale());
  const th = "whitespace-nowrap border-b border-(--cb-line) px-3.5 py-2.5 text-start font-semibold";
  return (
    <Land i={1} className="cb-pane overflow-hidden" aria-labelledby="customer-subscriptions">
      <h3 id="customer-subscriptions" className="px-5 pt-4 pb-2 text-[15px] font-semibold max-sm:px-4">
        {t("subscriptionsTitle")}
      </h3>
      {items.length === 0 ? (
        <p className="cb-muted px-5 pb-5 text-[13px] max-sm:px-4">{t("noSubscriptions")}</p>
      ) : (
        <ScrollRegion labelledBy="customer-subscriptions">
          <table className="w-full border-collapse text-[13.5px]">
            <caption className="sr-only">{t("subscriptionsTitle")}</caption>
            <thead>
              <tr className="cb-muted bg-(--cb-surface-2) text-xs">
                <th scope="col" className={`${th} ps-5 max-sm:ps-4`}>
                  {t("colProduct")}
                </th>
                <th scope="col" className={th}>
                  {t("colStatus")}
                </th>
                <th scope="col" className={th}>
                  {t("colUsers")}
                </th>
                <th scope="col" className={`${th} max-md:hidden`}>
                  {t("colStarted")}
                </th>
                <th scope="col" className={`${th} pe-5`}>
                  {t("colRenews")}
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((s) => (
                <tr key={s.id} className="border-t border-(--cb-line)">
                  <td className="py-2.5 ps-5 pe-3.5 font-semibold max-sm:ps-4" dir="auto">
                    {s.product}
                  </td>
                  <td className="px-3.5 py-2.5 whitespace-nowrap">
                    <StatusBadge status={s.status} />
                  </td>
                  <td className="cb-muted px-3.5 py-2.5 whitespace-nowrap">{number.format(s.users)}</td>
                  <td className="cb-muted px-3.5 py-2.5 whitespace-nowrap max-md:hidden">
                    {fmt.calendarDay(s.startedOn)}
                  </td>
                  <td className="cb-muted py-2.5 ps-3.5 pe-5 whitespace-nowrap">
                    {s.renewsOn === null ? "—" : fmt.calendarDay(s.renewsOn)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollRegion>
      )}
    </Land>
  );
}
