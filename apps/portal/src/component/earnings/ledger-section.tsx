"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { EarningStatusSchema, type EarningStatus, type LedgerEntry, type LedgerPage, type NextStep } from "@melp/contracts/draft";
import { Link } from "../../i18n/navigation";
import { SelectMenu } from "../form/select-menu";
import { Amount } from "../format/amount";
import { useDateFormat } from "../format/use-date-format";
import { StatePanel } from "../state/state-panel";
import { ScrollRegion } from "../layout/scroll-region";
import type { EarningsApi } from "./earnings-api";
import { failureKey, isAccessLoss, type AccessLoss, type FailureKey } from "./earnings-model";
import { Freshness, HEADING, Section, SectionLoading, SectionProblem, StatusBadge } from "./earnings-parts";

const ALL = "all";
type StatusChoice = EarningStatus | typeof ALL;
const STATUS_CHOICES: readonly StatusChoice[] = [ALL, ...EarningStatusSchema.options];

type Rows =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; page: LedgerPage }>
  | Readonly<{ status: "failed"; failure: FailureKey }>;

type More = Readonly<{ status: "idle" }> | Readonly<{ status: "loading" }> | Readonly<{ status: "failed"; failure: FailureKey }>;

type Props = Readonly<{ api: EarningsApi; onAccessLost: (loss: AccessLoss) => void }>;

/**
 * Ledger rows, newest first, with source, status and the next eligibility
 * reason, a page at a time. Read-only: the partner never edits an entry. A
 * failed read (first page or a new filter) shows no rows, so no stale amount
 * reads as current; a failed further page keeps the rows already shown.
 */
export function LedgerSection({ api, onAccessLost }: Props) {
  const t = useTranslations("Earnings");
  const filterId = useId();
  const [filter, setFilter] = useState<EarningStatus | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [rows, setRows] = useState<Rows>({ status: "loading" });
  const [more, setMore] = useState<More>({ status: "idle" });
  /** Bumped by every first-page read, so a further page asked for under an older filter is dropped. */
  const generation = useRef(0);

  useEffect(() => {
    generation.current += 1;
    let live = true;
    void api.ledger({ status: filter, cursor: null }).then((result) => {
      if (!live) return;
      if (result.kind === "ok") {
        setRows({ status: "ready", page: result.data });
        return;
      }
      const failure = failureKey(result);
      setRows({ status: "failed", failure });
      if (isAccessLoss(failure)) onAccessLost(failure);
    });
    return () => {
      live = false;
    };
  }, [api, filter, attempt, onAccessLost]);

  const reread = () => {
    setRows({ status: "loading" });
    setMore({ status: "idle" });
  };
  const changeFilter = (choice: StatusChoice) => {
    const next = choice === ALL ? null : choice;
    if (next === filter) return;
    reread();
    setFilter(next);
  };
  const again = () => {
    reread();
    setAttempt((n) => n + 1);
    document.getElementById(HEADING.ledger)?.focus();
  };

  const loadMore = async (page: LedgerPage) => {
    if (page.nextCursor === null || more.status === "loading") return;
    const asked = generation.current;
    setMore({ status: "loading" });
    const result = await api.ledger({ status: filter, cursor: page.nextCursor });
    if (asked !== generation.current) return;
    if (result.kind === "ok") {
      const seen = new Set(page.items.map((e) => e.id));
      // an entry posted between pages can shift one onto the next page: show it once
      const items = [...page.items, ...result.data.items.filter((e) => !seen.has(e.id))];
      setRows({ status: "ready", page: { ...result.data, items } });
      setMore({ status: "idle" });
      return;
    }
    const failure = failureKey(result);
    setMore({ status: "failed", failure });
    if (isAccessLoss(failure)) onAccessLost(failure);
  };

  const statusOptions = STATUS_CHOICES.map((s) => ({ value: s, label: s === ALL ? t("allStatuses") : t(`status_${s}`) }));
  const aside = (
    <div className="flex flex-wrap items-center gap-3">
      {rows.status === "ready" && <Freshness at={rows.page.refreshedAt} />}
      <label htmlFor={filterId} className="sr-only">{t("statusFilter")}</label>
      <SelectMenu<StatusChoice> id={filterId} size="sm" className="w-40" options={statusOptions} value={filter ?? ALL} onChange={changeFilter} />
    </div>
  );

  return (
    <Section id={HEADING.ledger} title={t("ledgerTitle")} i={2} busy={rows.status === "loading" || more.status === "loading"} aside={aside}>
      {rows.status === "loading" && <SectionLoading label={t("loadingLedger")} />}
      {rows.status === "failed" && <SectionProblem failure={rows.failure} onRetry={again} />}
      {rows.status === "ready" && (
        <LedgerBody page={rows.page} filtered={filter !== null} onClear={() => changeFilter(ALL)} more={more} onMore={() => void loadMore(rows.page)} />
      )}
    </Section>
  );
}

type BodyProps = Readonly<{ page: LedgerPage; filtered: boolean; onClear: () => void; more: More; onMore: () => void }>;

function LedgerBody({ page, filtered, onClear, more, onMore }: BodyProps) {
  const t = useTranslations("Earnings");
  if (page.items.length === 0 && filtered) {
    return (
      <StatePanel kind="noResults" size="compact" headingLevel={3} className="px-5 py-8 max-sm:px-4" title={t("noMatchTitle")}
        actions={<button type="button" className="m-btn m-btn-ink" onClick={onClear}>{t("clearFilter")}</button>} />
    );
  }
  if (page.items.length === 0) {
    return (
      <StatePanel kind="empty" size="compact" layout="split" headingLevel={3} className="p-5 max-sm:p-4" title={t("noEntriesTitle")} description={t("howAccrues")} />
    );
  }
  return (
    <>
      <ScrollRegion labelledBy={HEADING.ledger}>
        <LedgerTable items={page.items} />
      </ScrollRegion>
      {page.nextCursor !== null && (
        <div className="flex flex-wrap items-center gap-3 border-t border-(--cb-line) px-5 py-3 max-sm:px-4">
          {/* aria-disabled, not disabled: the button keeps focus while the page loads */}
          <button type="button" className="m-btn" onClick={onMore} aria-disabled={more.status === "loading"}>
            {more.status === "loading" ? t("loadingMore") : t("showMore")}
          </button>
          {more.status === "failed" && (
            <p role="alert" className="m-alert min-w-0 flex-1 text-[13px]" data-tone="error">
              <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
              <span>{t(more.failure)} {t("moreKept")}</span>
            </p>
          )}
        </div>
      )}
    </>
  );
}

function LedgerTable({ items }: Readonly<{ items: readonly LedgerEntry[] }>) {
  const t = useTranslations("Earnings");
  const fmt = useDateFormat();
  const th = "whitespace-nowrap border-b border-(--cb-line) px-3.5 py-2.5 text-start font-semibold";
  return (
    <table className="w-full border-collapse text-[13.5px]">
      <caption className="sr-only">{t("ledgerCaption")}</caption>
      <thead>
        <tr className="cb-muted bg-(--cb-surface-2) text-xs">
          <th scope="col" className={`${th} ps-5 max-sm:ps-4`}>{t("colSource")}</th>
          <th scope="col" className={th}>{t("colStatus")}</th>
          <th scope="col" className={th}>{t("colNext")}</th>
          <th scope="col" className={th}>{t("colPosted")}</th>
          <th scope="col" className={`${th} pe-5 text-end max-sm:pe-4`}>{t("colAmount")}</th>
        </tr>
      </thead>
      <tbody>
        {items.map((entry) => (
          <tr key={entry.id} className="border-b border-(--cb-line) align-top last:border-b-0">
            <td className="min-w-48 py-2.5 ps-5 pe-3.5 max-sm:ps-4">
              <SourceCell entry={entry} />
            </td>
            <td className="whitespace-nowrap px-3.5 py-2.5"><StatusBadge status={entry.status} /></td>
            <td className="cb-muted min-w-56 px-3.5 py-2.5 leading-snug"><NextStepText next={entry.next} /></td>
            <td className="cb-muted whitespace-nowrap px-3.5 py-2.5"><time dateTime={entry.postedAt}>{fmt.day(entry.postedAt)}</time></td>
            <td className="whitespace-nowrap py-2.5 ps-3.5 pe-5 text-end font-semibold max-sm:pe-4"><Amount money={entry.amount} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SourceCell({ entry }: Readonly<{ entry: LedgerEntry }>) {
  const t = useTranslations("Earnings");
  const { source } = entry;
  return (
    <div className="grid leading-[1.3]">
      {source.dealId === null
        ? <b className="font-semibold" dir="auto">{source.reference}</b>
        : <Link href={{ pathname: "/deals", query: { deal: source.dealId } }} className="font-semibold underline-offset-[3px] hover:underline" dir="auto">{source.reference}</Link>}
      <small className="cb-faint text-xs">{t(`source_${source.kind}`)}</small>
      {entry.reversalOf !== null && <small className="cb-muted text-xs">{t("correction")}</small>}
    </div>
  );
}

/** What has to happen next for the entry to move on, in words. */
function NextStepText({ next }: Readonly<{ next: NextStep }>) {
  const t = useTranslations("Earnings");
  const fmt = useDateFormat();
  switch (next.kind) {
    case "refund_hold":
      return <>{t("next_refund_hold", { date: fmt.calendarDay(next.until) })}</>;
    case "next_payout":
      return <>{t("next_next_payout", { date: fmt.calendarDay(next.on) })}</>;
    case "held":
      return <>{t(`next_held_${next.reason}`)}</>;
    case "paid":
      return <>{t("next_paid", { date: fmt.calendarDay(next.paidOn) })}</>;
    default:
      return <>{t(`next_${next.kind}`)}</>;
  }
}
