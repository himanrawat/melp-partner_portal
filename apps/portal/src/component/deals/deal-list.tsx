"use client";

import { useId } from "react";
import { Search, Star } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  DealStatusSchema,
  type DealKind,
  type DealListResponse,
  type DealStatus,
  type DealSummary,
  type DealTab,
  type Eligibility,
} from "@melp/contracts";
import { Land } from "../../components/corbel/components/land";
import { Segmented, segmentTabId } from "../../components/corbel/components/segmented";
import { SelectMenu } from "../form/select-menu";
import { useDateFormat } from "../format/use-date-format";
import { RetryButton } from "../state/retry-button";
import { StatePanel } from "../state/state-panel";
import type { DealQuery } from "./deals-api";
import type { FailureKey } from "./deals-model";
import { Freshness, LIST_HEADING, Problem, StatusBadge } from "./deals-parts";

const TABS: readonly DealTab[] = ["outbound", "inbound", "favorites"];
const ALL = "all";
type StatusChoice = DealStatus | typeof ALL;
const STATUS_CHOICES: readonly StatusChoice[] = [ALL, ...DealStatusSchema.options];

/** Failures that mean the records may no longer be this person's to see: the last results and counts are hidden, not kept. */
const HIDES_ROWS: ReadonlySet<FailureKey> = new Set(["failSession", "failDenied"]);

export type ListProps = Readonly<{
  /** null: no deals source yet (before backend phase B-4). */
  list: DealListResponse | null;
  query: DealQuery;
  onQuery: (change: Partial<DealQuery>) => void;
  loading: boolean;
  failure: FailureKey | null;
  /** Records with a request on its way, from the list or the detail: their star waits until it ends. */
  rowBusy: ReadonlySet<string>;
  /** Failed favorite changes, by record: each keeps its own reason until that record is changed again. */
  favoriteProblem: Readonly<Record<string, FailureKey>>;
  onOpen: (id: string) => void;
  onRegister: (kind: DealKind) => void;
  onFavorite: (item: DealSummary) => void;
  /** Reads the list again; offered where nothing else (a tab or filter) would. */
  onRetry: () => void;
}>;

export function DealList(props: ListProps) {
  const { list } = props;
  if (list === null)
    return (
      <NotConnected
        failure={props.failure}
        loading={props.loading}
        onRegister={props.onRegister}
        onRetry={props.onRetry}
      />
    );
  return <Connected {...props} list={list} />;
}

function Connected({
  list,
  query,
  onQuery,
  loading,
  failure,
  rowBusy,
  favoriteProblem,
  onOpen,
  onRegister,
  onFavorite,
}: ListProps & Readonly<{ list: DealListResponse }>) {
  const t = useTranslations("Deals");
  const ids = { status: useId(), search: useId(), panel: useId() };
  const filtered = query.status !== null || query.q.trim() !== "";
  const nothingYet = list.counts.inbound + list.counts.outbound === 0;
  const statusOptions = STATUS_CHOICES.map((s) => ({
    value: s,
    label: s === ALL ? t("allStatuses") : t(`status_${s}`),
  }));
  const hideRows = failure !== null && HIDES_ROWS.has(failure);

  return (
    <div className="grid gap-4 max-sm:gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="cb-noscroll -m-0.75 max-w-full overflow-x-auto p-0.75">
          <Segmented
            tabs
            panelId={ids.panel}
            label={t("tabsLabel")}
            items={TABS.map((id) => ({ id, label: t(`tab_${id}`) }))}
            value={query.tab}
            counts={hideRows ? undefined : list.counts}
            onChange={(tab) => onQuery({ tab })}
          />
        </div>
        {/* after a denial the cached eligibility is not current, so no registration is offered from it */}
        {!hideRows && <RegisterButtons eligibility={list.eligibility} onRegister={onRegister} />}
      </div>

      <search className="flex flex-wrap items-end gap-2.5" aria-label={t("filtersLabel")}>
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

      {failure && <Problem failure={failure} kept={hideRows ? "noRowsShown" : "keptFilters"} />}

      <Land
        i={2}
        id={ids.panel}
        role="tabpanel"
        className="cb-pane overflow-hidden"
        aria-labelledby={`${segmentTabId(ids.panel, query.tab)} ${LIST_HEADING}`}
        aria-busy={loading}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-(--cb-line) px-5 py-3 max-sm:px-4">
          {/* tabIndex -1: focus returns here from a detail or the form; it is not a tab stop */}
          <h2 id={LIST_HEADING} tabIndex={-1} className="text-[14px] font-semibold" aria-live="polite">
            {hideRows ? t("errorTitle") : t("total", { count: list.total })}
          </h2>
          {!hideRows && <Freshness at={list.refreshedAt} />}
        </div>
        {!hideRows && list.items.length > 0 && (
          <Table items={list.items} busy={rowBusy} problem={favoriteProblem} onOpen={onOpen} onFavorite={onFavorite} />
        )}
        {!hideRows && list.items.length === 0 && (
          <EmptyList
            filtered={filtered}
            nothingYet={nothingYet}
            tab={query.tab}
            list={list}
            onClear={() => onQuery({ status: null, q: "" })}
          />
        )}
      </Land>
    </div>
  );
}

function RegisterButtons({
  eligibility,
  onRegister,
}: Readonly<{ eligibility: DealListResponse["eligibility"] | null; onRegister: (kind: DealKind) => void }>) {
  const t = useTranslations("Deals");
  const deal = eligibility === null || eligibility.deal.allowed;
  const referral = eligibility === null || eligibility.referral.allowed;
  return (
    <div className="flex flex-wrap gap-2">
      {referral && (
        <button type="button" className={`m-btn ${deal ? "" : "m-btn-primary"}`} onClick={() => onRegister("referral")}>
          {t("registerReferral")}
        </button>
      )}
      {deal && (
        <button type="button" className="m-btn m-btn-primary" onClick={() => onRegister("deal")}>
          {t("registerDeal")}
        </button>
      )}
    </div>
  );
}

function Table({
  items,
  busy,
  problem,
  onOpen,
  onFavorite,
}: Readonly<{
  items: readonly DealSummary[];
  busy: ReadonlySet<string>;
  problem: ListProps["favoriteProblem"];
  onOpen: (id: string) => void;
  onFavorite: (item: DealSummary) => void;
}>) {
  const t = useTranslations("Deals");
  const fmt = useDateFormat();
  const th = "whitespace-nowrap border-b border-(--cb-line) px-3.5 py-2.5 text-start font-semibold";
  return (
    <div className="cb-scroll overflow-x-auto">
      <table className="w-full border-collapse text-[13.5px]">
        <caption className="sr-only">{t("tableCaption")}</caption>
        <thead>
          <tr className="cb-muted bg-(--cb-surface-2) text-xs">
            <th scope="col" className={`${th} w-10 ps-5 max-sm:ps-4`}>
              <span className="sr-only">{t("favoriteColumn")}</span>
            </th>
            <th scope="col" className={th}>
              {t("colCompany")}
            </th>
            <th scope="col" className={`${th} max-md:hidden`}>
              {t("colKind")}
            </th>
            <th scope="col" className={th}>
              {t("colStatus")}
            </th>
            <th scope="col" className={`${th} max-lg:hidden`}>
              {t("colProtection")}
            </th>
            <th scope="col" className={`${th} max-lg:hidden`}>
              {t("colOwner")}
            </th>
            <th scope="col" className={`${th} pe-5 max-sm:hidden`}>
              {t("colUpdated")}
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((d) => (
            <tr key={d.id} className="cb-row border-b border-(--cb-line) align-middle last:border-b-0">
              <td className="py-1.5 ps-5 pe-1 max-sm:ps-4">
                <button
                  type="button"
                  aria-pressed={d.favorite}
                  aria-label={t("favorite", { company: d.company })}
                  aria-describedby={problem[d.id] === undefined ? undefined : `fav-${d.id}`}
                  aria-disabled={busy.has(d.id) || undefined}
                  aria-busy={busy.has(d.id) || undefined}
                  onClick={() => {
                    // focusable while saving (aria-disabled), so a repeat press is ignored here
                    if (!busy.has(d.id)) onFavorite(d);
                  }}
                  className="cb-muted grid h-8 w-8 place-items-center rounded-full transition-colors hover:bg-(--cb-well) hover:text-(--cb-text) aria-disabled:cursor-progress aria-disabled:opacity-60"
                >
                  <Star size={16} strokeWidth={1.8} aria-hidden="true" fill={d.favorite ? "currentColor" : "none"} />
                </button>
              </td>
              <td className="min-w-48 px-3.5 py-2">
                <button
                  type="button"
                  onClick={() => onOpen(d.id)}
                  className="grid text-start leading-[1.3] underline-offset-[3px] hover:underline"
                >
                  <b className="font-semibold" dir="auto">
                    {d.company}
                  </b>
                  {d.title && (
                    <small className="cb-faint text-xs" dir="auto">
                      {d.title}
                    </small>
                  )}
                </button>
                <FavoriteProblem id={`fav-${d.id}`} failure={problem[d.id]} />
              </td>
              <td className="cb-muted px-3.5 py-2 whitespace-nowrap max-md:hidden">{t(`kind_${d.kind}`)}</td>
              <td className="px-3.5 py-2 whitespace-nowrap">
                <StatusBadge status={d.status} />
              </td>
              <td className="cb-muted px-3.5 py-2 whitespace-nowrap max-lg:hidden">
                {d.protectionEndsAt ? (
                  <time dateTime={d.protectionEndsAt}>{fmt.day(d.protectionEndsAt)}</time>
                ) : (
                  <span aria-label={t("noProtection")}>—</span>
                )}
              </td>
              <td className="cb-muted px-3.5 py-2 whitespace-nowrap max-lg:hidden" dir="auto">
                {d.owner ?? t("formerMember")}
              </td>
              <td className="cb-muted py-2 ps-3.5 pe-5 whitespace-nowrap max-sm:hidden">
                <time dateTime={d.updatedAt}>{fmt.day(d.updatedAt)}</time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A record's failed favorite change, with its own reason. */
function FavoriteProblem({ id, failure }: Readonly<{ id: string; failure: FailureKey | undefined }>) {
  const t = useTranslations("Deals");
  if (failure === undefined) return null;
  // an outage may follow a star that was saved: the outcome is unknown until the list is read again
  const text = failure === "failUnavailable" ? t("changeUnconfirmed") : `${t(failure)} ${t("kept")}`;
  return (
    <p id={id} role="alert" className="mt-1 text-[12px] font-semibold text-(--m-red-700)">
      {text}
    </p>
  );
}

function EmptyList({
  filtered,
  nothingYet,
  tab,
  list,
  onClear,
}: Readonly<{ filtered: boolean; nothingYet: boolean; tab: DealTab; list: DealListResponse; onClear: () => void }>) {
  const t = useTranslations("Deals");
  const pane = "px-5 py-10 max-sm:px-4";
  if (filtered) {
    return (
      <StatePanel
        kind="noResults"
        headingLevel={3}
        className={pane}
        title={t("noMatchTitle")}
        description={t("noMatchBody")}
        actions={
          <button type="button" className="m-btn m-btn-ink" onClick={onClear}>
            {t("clearFilters")}
          </button>
        }
      />
    );
  }
  if (!nothingYet)
    return <StatePanel kind="empty" size="compact" headingLevel={3} className={pane} title={t(`emptyTab_${tab}`)} />;
  return (
    <StatePanel
      kind="empty"
      headingLevel={3}
      className={pane}
      title={t("emptyTitle")}
      description={
        <>
          <p>{t("emptyBody")}</p>
          <Eligibilities list={list} />
        </>
      }
    />
  );
}

/** What this account may register, and why not when it may not. */
function Eligibilities({ list }: Readonly<{ list: DealListResponse }>) {
  const t = useTranslations("Deals");
  const tTracks = useTranslations("Tracks");
  const line = (kind: DealKind, e: Eligibility) => {
    if (e.allowed)
      return list.track === null
        ? t(`canRegister_${kind}`)
        : t(`canRegisterTrack_${kind}`, { track: tTracks(list.track) });
    return t(`cannot_${e.reason}`, { kind: t(`kind_${kind}`) });
  };
  return (
    <ul className="grid max-w-2xl gap-1.5 text-[13px]">
      {(["deal", "referral"] as const).map((kind) => (
        <li key={kind} className="cb-well rounded-xl px-3.5 py-2.5">
          {line(kind, list.eligibility[kind])}
        </li>
      ))}
    </ul>
  );
}

type NotConnectedProps = Readonly<{
  failure: FailureKey | null;
  /** a list read (Try again) is on its way */
  loading: boolean;
  onRegister: (kind: DealKind) => void;
  onRetry: () => void;
}>;

/**
 * Before backend phase B-4: explains registration, eligibility and that
 * records will appear here. After a lost session or access (from a detail or
 * a change) nothing is known about the account's records: the page says why
 * and offers Try again instead of registration, until a read succeeds.
 */
function NotConnected({ failure, loading, onRegister, onRetry }: NotConnectedProps) {
  const t = useTranslations("Deals");
  const tCommon = useTranslations("Common");
  if (failure !== null && HIDES_ROWS.has(failure)) {
    return (
      <Land i={1} className="mx-auto w-full max-w-3xl py-6" aria-labelledby={LIST_HEADING} aria-busy={loading}>
        {/* focus moves to the heading when the list view opens; it is not a tab stop */}
        <StatePanel
          kind="loadFailed"
          headingId={LIST_HEADING}
          focusableHeading
          title={t("errorTitle")}
          description={<Problem failure={failure} kept="registrationClosed" />}
          actions={<RetryButton label={tCommon("retry")} busyLabel={t("loading")} busy={loading} onRetry={onRetry} />}
        />
      </Land>
    );
  }
  return (
    <Land i={1} className="mx-auto w-full max-w-3xl py-6" aria-labelledby={LIST_HEADING}>
      <StatePanel
        kind="empty"
        headingId={LIST_HEADING}
        focusableHeading
        title={t("emptyTitle")}
        description={
          <>
            <p>{t("emptyBody")}</p>
            <p>{t("eligibilityUnknown")}</p>
          </>
        }
        detail={t("notConnected")}
        actions={<RegisterButtons eligibility={null} onRegister={onRegister} />}
      />
    </Land>
  );
}
