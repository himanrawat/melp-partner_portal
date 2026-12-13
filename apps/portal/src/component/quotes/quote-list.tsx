"use client";

import { useId } from "react";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  QuoteStatusSchema,
  type QuoteAccess,
  type QuoteListResponse,
  type QuoteStatus,
  type QuoteSummary,
  type RequestPermission,
} from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { SelectMenu } from "../form/select-menu";
import { useDateFormat } from "../format/use-date-format";
import { StatePanel } from "../state/state-panel";
import type { QuoteQuery } from "./quotes-api";
import type { FailureKey } from "./quotes-model";
import { Amount, Freshness, LIST_HEADING, ManualPath, OrderLabel, Problem, StatusBadge } from "./quotes-parts";

const ALL = "all";
type StatusChoice = QuoteStatus | typeof ALL;
const STATUS_CHOICES: readonly StatusChoice[] = [ALL, ...QuoteStatusSchema.options];

/** Failures that mean the rows may no longer be this person's to see: the last results are hidden, not kept. */
const HIDES_ROWS: ReadonlySet<FailureKey> = new Set(["failSession", "failDenied"]);

export type ListProps = Readonly<{
  /** null: no quotes source yet (before backend phase B-6). */
  list: QuoteListResponse | null;
  query: QuoteQuery;
  onQuery: (change: Partial<QuoteQuery>) => void;
  loading: boolean;
  failure: FailureKey | null;
  onOpen: (id: string) => void;
  onRequest: () => void;
}>;

export function QuoteList(props: ListProps) {
  const { list } = props;
  if (list === null) return <NoQuotes access={null} request={null} onRequest={props.onRequest} />;
  if (!list.access.granted) return <NoQuotes access={list.access} request={list.request} onRequest={props.onRequest} />;
  return <Granted {...props} list={list} />;
}

/**
 * No quotes to show: before B-6, outside the pilot, or none requested yet.
 * Each explains the manual request path and who can start it.
 */
function NoQuotes({
  access,
  request,
  onRequest,
}: Readonly<{ access: QuoteAccess | null; request: RequestPermission | null; onRequest: () => void }>) {
  const t = useTranslations("Quotes");
  let body = t("notConnected");
  const denied = access !== null && !access.granted;
  if (access !== null && !access.granted) body = t(`denied_${access.reason}`);
  else if (request !== null) body = t("noneBody");
  return (
    <Land immediate className="cb-pane grid gap-6 p-5 sm:p-6" aria-labelledby={LIST_HEADING}>
      {/* focus returns to the heading from a quote or the form */}
      <StatePanel
        kind={denied ? "noAccess" : "empty"}
        headingId={LIST_HEADING}
        focusableHeading
        title={denied ? t("deniedTitle") : t("noneTitle")}
        description={body}
        actions={request === null ? undefined : <RequestControl request={request} onRequest={onRequest} />}
      />
      <ManualPath />
    </Land>
  );
}

/** The request button when this person may request a quote; otherwise why not, in words. */
function RequestControl({ request, onRequest }: Readonly<{ request: RequestPermission; onRequest: () => void }>) {
  const t = useTranslations("Quotes");
  if (request.allowed)
    return (
      <button type="button" className="m-btn m-btn-primary" onClick={onRequest}>
        {t("requestQuote")}
      </button>
    );
  return <p className="cb-muted max-w-sm text-[12.5px]">{t(`cannot_${request.reason}`)}</p>;
}

function Granted({
  list,
  query,
  onQuery,
  loading,
  failure,
  onOpen,
  onRequest,
}: ListProps & Readonly<{ list: QuoteListResponse }>) {
  const t = useTranslations("Quotes");
  const ids = { status: useId(), search: useId() };
  const filtered = query.status !== null || query.q.trim() !== "";
  const statusOptions = STATUS_CHOICES.map((s) => ({
    value: s,
    label: s === ALL ? t("allStatuses") : t(`status_${s}`),
  }));
  const hideRows = failure !== null && HIDES_ROWS.has(failure);
  if (failure === null && !filtered && list.total === 0)
    return <NoQuotes access={list.access} request={list.request} onRequest={onRequest} />;

  return (
    <div className="grid gap-4 max-sm:gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <search className="flex flex-1 flex-wrap items-end gap-2.5" aria-label={t("filtersLabel")}>
          <div className="grid min-w-0 gap-1">
            <label htmlFor={ids.status} className="cb-muted text-[12px] font-semibold">
              {t("statusFilter")}
            </label>
            <SelectMenu<StatusChoice>
              id={ids.status}
              size="sm"
              className="w-48"
              options={statusOptions}
              value={query.status ?? ALL}
              onChange={(s) => onQuery({ status: s === ALL ? null : s })}
            />
          </div>
          <div className="grid min-w-0 flex-[1_1_220px] gap-1 sm:max-w-[340px]">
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
        {/* after a lost session or access the cached permission and its options are not current */}
        {!hideRows && <RequestControl request={list.request} onRequest={onRequest} />}
      </div>

      {failure && <Problem failure={failure} kept={hideRows ? "noRowsShown" : "keptFilters"} />}

      <Land i={2} className="cb-pane overflow-hidden" aria-labelledby={LIST_HEADING} aria-busy={loading}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-(--cb-line) px-5 py-3 max-sm:px-4">
          {/* tabIndex -1: focus returns here from a quote or the form; it is not a tab stop */}
          <h2 id={LIST_HEADING} tabIndex={-1} className="text-[14px] font-semibold" aria-live="polite">
            {hideRows ? t("errorTitle") : t("total", { count: list.total })}
          </h2>
          {!hideRows && <Freshness at={list.refreshedAt} />}
        </div>
        {!hideRows && list.items.length > 0 && <Table items={list.items} onOpen={onOpen} />}
        {!hideRows && list.items.length === 0 && (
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
    </div>
  );
}

function Table({ items, onOpen }: Readonly<{ items: readonly QuoteSummary[]; onOpen: (id: string) => void }>) {
  const t = useTranslations("Quotes");
  const fmt = useDateFormat();
  // alignment is added per column: one text-align class each, so none overrides another
  const cell = "whitespace-nowrap border-b border-(--cb-line) px-3.5 py-2.5 font-semibold";
  const th = `${cell} text-start`;
  return (
    <div className="cb-scroll overflow-x-auto">
      <table className="w-full border-collapse text-[13.5px]">
        <caption className="sr-only">{t("tableCaption")}</caption>
        <thead>
          <tr className="cb-muted bg-(--cb-surface-2) text-xs">
            <th scope="col" className={`${th} ps-5 max-sm:ps-4`}>
              {t("colQuote")}
            </th>
            <th scope="col" className={th}>
              {t("colStatus")}
            </th>
            <th scope="col" className={`${th} max-md:hidden`}>
              {t("colOrder")}
            </th>
            <th scope="col" className={`${cell} text-end`}>
              {t("colTotal")}
            </th>
            <th scope="col" className={`${th} pe-5 max-sm:hidden`}>
              {t("colUpdated")}
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((q) => (
            <tr key={q.id} className="cb-row border-b border-(--cb-line) align-middle last:border-b-0">
              <td className="min-w-48 py-2 ps-5 pe-3.5 max-sm:ps-4">
                <button
                  type="button"
                  onClick={() => onOpen(q.id)}
                  className="grid text-start leading-[1.3] underline-offset-[3px] hover:underline"
                >
                  <b className="font-semibold" dir="auto">
                    {q.customer}
                  </b>
                  <small className="cb-faint text-xs" dir="auto">
                    {q.reference}
                  </small>
                </button>
              </td>
              <td className="px-3.5 py-2 whitespace-nowrap">
                <StatusBadge status={q.status} />
              </td>
              <td className="px-3.5 py-2 max-md:hidden">
                <OrderLabel state={q.order} />
              </td>
              <td className="px-3.5 py-2 text-end whitespace-nowrap">
                {q.total === null ? (
                  <span className="cb-faint text-[12.5px]">{t("notPriced")}</span>
                ) : (
                  <Amount money={q.total} />
                )}
              </td>
              <td className="cb-muted py-2 ps-3.5 pe-5 whitespace-nowrap max-sm:hidden">
                <time dateTime={q.updatedAt}>{fmt.day(q.updatedAt)}</time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
