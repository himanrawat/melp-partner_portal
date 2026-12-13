"use client";

import { useTranslations } from "next-intl";
import type { SupportCase } from "@melp/contracts/draft";
import { useDateFormat } from "../format/use-date-format";
import { StatusDot } from "./support-parts";

type Props = Readonly<{
  items: readonly SupportCase[];
  onOpen: (id: string) => void;
}>;

/** The organization's cases, newest activity first, as the Corbel orders table lays them out. */
export function CaseTable({ items, onOpen }: Props) {
  const t = useTranslations("Support");
  return (
    <div className="cb-scroll -mx-5 overflow-x-auto max-sm:-mx-4">
      <table className="w-full border-collapse text-[13.5px]">
        <caption className="sr-only">{t("tableCaption")}</caption>
        <thead>
          <tr className="cb-muted bg-(--cb-surface-2) text-xs">
            <Th className="ps-5 max-sm:ps-4">{t("colCase")}</Th>
            <Th className="max-md:hidden">{t("colTopic")}</Th>
            <Th>{t("colStatus")}</Th>
            <Th className="pe-5 max-sm:hidden">{t("colUpdated")}</Th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <Row key={item.id} item={item} onOpen={onOpen} />
          ))}
        </tbody>
      </table>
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

function Row({ item, onOpen }: Readonly<{ item: SupportCase; onOpen: (id: string) => void }>) {
  const t = useTranslations("Support");
  const fmt = useDateFormat();
  return (
    <tr className="cb-row border-b border-(--cb-line) align-middle last:border-b-0">
      <td className="min-w-52 py-2 ps-5 pe-3.5 max-sm:ps-4">
        {/* a native button opens the sheet: the row itself is not made focusable */}
        <button
          type="button"
          onClick={() => onOpen(item.id)}
          className="grid text-start leading-[1.3] underline-offset-[3px] hover:underline"
        >
          <b className="font-semibold" dir="auto">
            {item.subject}
          </b>
          <small className="cb-faint text-xs">
            <bdi>{item.reference}</bdi>
          </small>
        </button>
      </td>
      <td className="cb-muted px-3.5 py-2 whitespace-nowrap max-md:hidden">{t(`topic_${item.topic}`)}</td>
      <td className="px-3.5 py-2 whitespace-nowrap">
        <StatusDot status={item.status} />
      </td>
      <td className="cb-muted py-2 ps-3.5 pe-5 text-[12.5px] whitespace-nowrap max-sm:hidden">
        <time dateTime={item.updatedAt}>{fmt.moment(item.updatedAt)}</time>
      </td>
    </tr>
  );
}
