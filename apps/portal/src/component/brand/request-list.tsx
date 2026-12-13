"use client";

import { useTranslations } from "next-intl";
import type { BrandRequest, BrandRequestListResponse } from "@melp/contracts/draft";
import { useDateFormat } from "../format/use-date-format";
import { ScrollRegion } from "../layout/scroll-region";
import { useLocalDay } from "./use-local-day";
import { StatePanel } from "../state/state-panel";
import { RequestFlow } from "./asset-library";
import { stopUseState } from "./brand-model";
import { Freshness, HEADING, StatusDot } from "./brand-parts";

type Props = Readonly<{
  list: BrandRequestListResponse;
  onOpen: (id: string) => void;
  /** Opens the library tab, where each request starts; null when the library has nothing to request. */
  onBrowse: (() => void) | null;
}>;

/** The organization's requests, newest first, as the Corbel orders table lays them out. */
export function RequestList({ list, onOpen, onBrowse }: Props) {
  const t = useTranslations("Brand");
  if (list.items.length === 0) {
    return (
      <div className="grid gap-6">
        <StatePanel
          kind="empty"
          headingId={HEADING.requests}
          focusableHeading
          title={t("noRequestsTitle")}
          description={t("noRequestsBody")}
          actions={
            onBrowse === null ? undefined : (
              <button type="button" className="m-btn m-btn-ink" onClick={onBrowse}>
                {t("browseLibrary")}
              </button>
            )
          }
        />
        <RequestFlow />
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        {/* tabIndex -1: focus returns here when a request sheet closes after a send; it is not a tab stop */}
        <h2 id={HEADING.requests} tabIndex={-1} className="text-[15px] font-semibold">
          {t("requestsTitle", { count: list.items.length })}
        </h2>
        <Freshness at={list.refreshedAt} />
      </header>
      <div className="-mx-5 max-sm:-mx-4">
        <ScrollRegion labelledBy={HEADING.requests}>
          <table className="w-full border-collapse text-[13.5px]">
            <caption className="sr-only">{t("tableCaption")}</caption>
            <thead>
              <tr className="cb-muted bg-(--cb-surface-2) text-xs">
                <Th className="ps-5 max-sm:ps-4">{t("colRequest")}</Th>
                <Th className="max-md:hidden">{t("colUse")}</Th>
                <Th>{t("colStatus")}</Th>
                <Th className="pe-5 max-sm:hidden">{t("colWhen")}</Th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((request) => (
                <Row key={request.id} request={request} onOpen={onOpen} />
              ))}
            </tbody>
          </table>
        </ScrollRegion>
      </div>
    </div>
  );
}

function Th({ className = "", children }: Readonly<{ className?: string; children: string }>) {
  return (
    <th
      scope="col"
      className={`border-y border-(--cb-line) px-3.5 py-2.5 text-start font-semibold whitespace-nowrap ${className}`}
    >
      {children}
    </th>
  );
}

function Row({ request, onOpen }: Readonly<{ request: BrandRequest; onOpen: (id: string) => void }>) {
  const t = useTranslations("Brand");
  return (
    <tr className="cb-row border-b border-(--cb-line) align-middle last:border-b-0">
      <td className="min-w-52 py-2 ps-5 pe-3.5 max-sm:ps-4">
        {/* a native button opens the sheet: the row itself is not made focusable */}
        <button
          type="button"
          onClick={() => onOpen(request.id)}
          className="grid text-start leading-[1.3] underline-offset-[3px] hover:underline"
        >
          <b className="font-semibold" dir="auto">
            {request.assetName}
          </b>
          <small className="cb-faint text-xs" dir="auto">
            {request.reference}
          </small>
        </button>
        {/* the When column is hidden on a phone: a stop-use day, the one date that asks something of the partner, shows here instead */}
        {request.revocation !== null && (
          <small className="block text-xs sm:hidden">
            <When request={request} />
          </small>
        )}
      </td>
      <td className="cb-muted px-3.5 py-2 whitespace-nowrap max-md:hidden">{t(`channel_${request.channel}`)}</td>
      <td className="px-3.5 py-2 whitespace-nowrap">
        <StatusDot status={request.status} />
      </td>
      <td className="py-2 ps-3.5 pe-5 whitespace-nowrap max-sm:hidden">
        <When request={request} />
      </td>
    </tr>
  );
}

/** The stop-use day for a revoked use (the one date that asks something of the partner), otherwise the last change. */
function When({ request }: Readonly<{ request: BrandRequest }>) {
  const t = useTranslations("Brand");
  const fmt = useDateFormat();
  const today = useLocalDay();
  if (request.revocation === null) {
    return (
      <time dateTime={request.updatedAt} className="cb-muted">
        {fmt.day(request.updatedAt)}
      </time>
    );
  }
  const date = fmt.calendarDay(request.revocation.stopUseBy);
  const passed = today !== null && stopUseState(request.revocation, today).kind === "passed";
  return (
    <span className="font-semibold text-(--cb-down)">
      {passed ? t("stopUsePassedShort", { date }) : t("stopUseByShort", { date })}
    </span>
  );
}
