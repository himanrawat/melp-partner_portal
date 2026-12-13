"use client";

import { useId } from "react";
import { Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  CustomerStatusSchema,
  type CustomerAccess,
  type CustomerListResponse,
  type CustomerStatus,
  type CustomerSummary,
} from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { SelectMenu } from "../form/select-menu";
import { useDateFormat } from "../format/use-date-format";
import { RetryButton } from "../state/retry-button";
import { StatePanel } from "../state/state-panel";
import type { CustomerQuery } from "./customers-api";
import type { FailureKey } from "./customers-model";
import { Freshness, LIST_HEADING, StatusBadge } from "./customers-parts";

const ALL = "all";
type StatusChoice = CustomerStatus | typeof ALL;
const STATUS_CHOICES: readonly StatusChoice[] = [ALL, ...CustomerStatusSchema.options];

export type ListProps = Readonly<{
  /** null: no customers source yet (before backend phase B-5). */
  list: CustomerListResponse | null;
  query: CustomerQuery;
  onQuery: (change: Partial<CustomerQuery>) => void;
  loading: boolean;
  /** A failed or denied read: the controls stay, and no customer data is shown. */
  failure: FailureKey | null;
  onRetry: () => void;
  onOpen: (id: string) => void;
}>;

export function CustomerList(props: ListProps) {
  const { list } = props;
  // the newest read failed: say so (with Try again) before anything an earlier answer said
  const ungranted = !list?.access.granted;
  if (props.failure !== null && ungranted) return <FailedList failure={props.failure} onRetry={props.onRetry} />;
  if (list === null) return <PilotScope access={null} />;
  if (!list.access.granted) return <PilotScope access={list.access} />;
  return <Granted {...props} list={list} />;
}

function Granted({
  list,
  query,
  onQuery,
  loading,
  failure,
  onRetry,
  onOpen,
}: ListProps & Readonly<{ list: CustomerListResponse }>) {
  const t = useTranslations("Customers");
  const ids = { status: useId(), search: useId() };
  const statusOptions = STATUS_CHOICES.map((s) => ({
    value: s,
    label: s === ALL ? t("allStatuses") : t(`status_${s}`),
  }));
  if (failure === null && list.assigned === 0) return <NoneAssigned />;

  return (
    <div className="grid gap-4 max-sm:gap-3">
      <search className="flex flex-wrap items-end gap-2.5" aria-label={t("filtersLabel")}>
        <div className="grid min-w-0 gap-1">
          <label htmlFor={ids.status} className="cb-muted text-[12px] font-semibold">
            {t("statusFilter")}
          </label>
          <SelectMenu<StatusChoice>
            id={ids.status}
            size="sm"
            className="w-44"
            options={statusOptions}
            value={query.status ?? ALL}
            onChange={(s) => onQuery({ status: s === ALL ? null : s })}
          />
        </div>
        <div className="grid min-w-0 flex-[1_1_220px] gap-1 sm:max-w-85">
          <label htmlFor={ids.search} className="cb-muted text-[12px] font-semibold">
            {t("search")}
          </label>
          <span className="relative">
            <Search
              size={15}
              className="cb-faint pointer-events-none absolute inset-s-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id={ids.search}
              type="search"
              className="m-input h-9 rounded-full ps-9 max-md:text-base"
              placeholder={t("searchPlaceholder")}
              value={query.q}
              onChange={(e) => onQuery({ q: e.target.value })}
              dir="auto"
            />
          </span>
        </div>
      </search>

      {failure ? (
        <FailedList failure={failure} onRetry={onRetry} />
      ) : (
        <Land i={2} className="cb-pane overflow-hidden" aria-labelledby={LIST_HEADING} aria-busy={loading}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-(--cb-line) px-5 py-3 max-sm:px-4">
            {/* tabIndex -1: focus returns here from a detail; it is not a tab stop */}
            <h2 id={LIST_HEADING} tabIndex={-1} className="text-[14px] font-semibold" aria-live="polite">
              {t("total", { count: list.total })}
            </h2>
            <Freshness at={list.refreshedAt} />
          </div>
          {list.items.length > 0 ? (
            <Table items={list.items} onOpen={onOpen} />
          ) : (
            <StatePanel
              kind="noResults"
              headingLevel={3}
              className="px-5 py-10 max-sm:px-4"
              title={t("noMatchTitle")}
              description={t("noMatchBody")}
              actions={
                <button type="button" className="m-btn m-btn-ink" onClick={() => onQuery({ status: null, q: "" })}>
                  {t("clearFilters")}
                </button>
              }
            />
          )}
        </Land>
      )}
    </div>
  );
}

function Table({ items, onOpen }: Readonly<{ items: readonly CustomerSummary[]; onOpen: (id: string) => void }>) {
  const t = useTranslations("Customers");
  const tOnb = useTranslations("Onboarding");
  const fmt = useDateFormat();
  const number = new Intl.NumberFormat(useLocale());
  const th = "whitespace-nowrap border-b border-(--cb-line) px-3.5 py-2.5 text-start font-semibold";
  return (
    <div className="cb-scroll overflow-x-auto">
      <table className="w-full border-collapse text-[13.5px]">
        <caption className="sr-only">{t("tableCaption")}</caption>
        <thead>
          <tr className="cb-muted bg-(--cb-surface-2) text-xs">
            <th scope="col" className={`${th} ps-5 max-sm:ps-4`}>
              {t("colCustomer")}
            </th>
            <th scope="col" className={th}>
              {t("colStatus")}
            </th>
            <th scope="col" className={`${th} max-md:hidden`}>
              {t("colUsers")}
            </th>
            <th scope="col" className={`${th} max-lg:hidden`}>
              {t("colSince")}
            </th>
            <th scope="col" className={`${th} pe-5 max-sm:hidden`}>
              {t("colRenews")}
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((c) => (
            <tr key={c.id} className="cb-row border-b border-(--cb-line) align-middle last:border-b-0">
              <td className="min-w-48 py-2 ps-5 pe-3.5 max-sm:ps-4">
                <button
                  type="button"
                  onClick={() => onOpen(c.id)}
                  className="grid text-start leading-[1.3] underline-offset-[3px] hover:underline"
                >
                  <b className="font-semibold" dir="auto">
                    {c.name}
                  </b>
                  <small className="cb-faint text-xs">{tOnb(`option_countryRegion.${c.country}`)}</small>
                </button>
              </td>
              <td className="px-3.5 py-2 whitespace-nowrap">
                <StatusBadge status={c.status} />
              </td>
              <td className="cb-muted px-3.5 py-2 whitespace-nowrap max-md:hidden">
                {c.users === null ? <Unknown /> : number.format(c.users)}
              </td>
              <td className="cb-muted px-3.5 py-2 whitespace-nowrap max-lg:hidden">
                <time dateTime={c.customerSince}>{fmt.calendarDay(c.customerSince)}</time>
              </td>
              <td className="cb-muted py-2 ps-3.5 pe-5 whitespace-nowrap max-sm:hidden">
                {c.renewsOn === null ? <Unknown /> : <time dateTime={c.renewsOn}>{fmt.calendarDay(c.renewsOn)}</time>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Unknown() {
  const t = useTranslations("Customers");
  return <span aria-label={t("unknown")}>—</span>;
}

/** Granted, but nothing is assigned yet: what the pilot covers and how customers arrive. */
function NoneAssigned() {
  const t = useTranslations("Customers");
  return (
    <Land i={1} className="cb-pane max-w-3xl p-6 max-sm:p-5" aria-labelledby={LIST_HEADING}>
      <StatePanel
        kind="empty"
        headingId={LIST_HEADING}
        focusableHeading
        title={t("noneTitle")}
        description={
          <>
            <p>{t("pilotBody")}</p>
            <p>{t("noneBody")}</p>
          </>
        }
      />
    </Land>
  );
}

/** No pilot grant (or no source yet before B-5): what Customers is for and why nothing is shown. */
/** A list read that failed: no customer data, the reason, and Try again. */
function FailedList({ failure, onRetry }: Readonly<{ failure: FailureKey; onRetry: () => void }>) {
  const t = useTranslations("Customers");
  const tCommon = useTranslations("Common");
  return (
    <section className="cb-pane max-w-3xl p-6 max-sm:p-5" aria-labelledby={LIST_HEADING}>
      {/* focus returns to the heading from a detail when the list could not be read */}
      <StatePanel
        kind="loadFailed"
        live
        headingId={LIST_HEADING}
        focusableHeading
        title={t("errorTitle")}
        description={`${t(failure)} ${t("noDataShown")}`}
        actions={<RetryButton label={tCommon("retry")} onRetry={onRetry} />}
      />
    </section>
  );
}

function PilotScope({ access }: Readonly<{ access: CustomerAccess | null }>) {
  const t = useTranslations("Customers");
  const reason = access !== null && !access.granted ? t(`denied_${access.reason}`) : t("notConnected");
  return (
    <Land i={1} className="cb-pane max-w-3xl p-6 max-sm:p-5" aria-labelledby={LIST_HEADING}>
      <StatePanel
        kind="noAccess"
        headingId={LIST_HEADING}
        focusableHeading
        title={t("pilotTitle")}
        description={
          <>
            <p>{t("pilotBody")}</p>
            <p className="text-(--cb-text)">{reason}</p>
          </>
        }
      />
    </Land>
  );
}
