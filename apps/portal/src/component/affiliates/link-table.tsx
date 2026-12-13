"use client";

import { Copy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { AffiliateLink, LinkPerformance } from "@melp/contracts/draft";
import { useDateFormat } from "../format/use-date-format";

type Props = Readonly<{
  items: readonly AffiliateLink[];
  onCopy: (link: AffiliateLink) => void;
}>;

/** The organization's links, newest first, as the Corbel orders table lays them out. */
export function LinkTable({ items, onCopy }: Props) {
  const t = useTranslations("Affiliates");
  return (
    <div className="cb-scroll -mx-5 overflow-x-auto max-sm:-mx-4">
      <table className="w-full border-collapse text-[13.5px]">
        <caption className="sr-only">{t("tableCaption")}</caption>
        <thead>
          <tr className="cb-muted bg-(--cb-surface-2) text-xs">
            <Th className="ps-5 max-sm:ps-4">{t("colLink")}</Th>
            <Th className="max-lg:hidden">{t("colStatus")}</Th>
            <Th className="text-end max-md:hidden">{t("colClicks")}</Th>
            <Th className="text-end max-md:hidden">{t("colSignUps")}</Th>
            <Th className="pe-5 text-end max-sm:pe-4">{t("colConversions")}</Th>
          </tr>
        </thead>
        <tbody>
          {items.map((link) => (
            <Row key={link.id} link={link} onCopy={onCopy} />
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

function Row({ link, onCopy }: Readonly<{ link: AffiliateLink; onCopy: (link: AffiliateLink) => void }>) {
  const t = useTranslations("Affiliates");
  const fmt = useDateFormat();
  return (
    <tr className="cb-row border-b border-(--cb-line) align-top last:border-b-0">
      <td className="min-w-64 py-3 ps-5 pe-3.5 max-sm:ps-4">
        <div className="grid gap-1">
          <b className="font-semibold" dir="auto">
            {link.name}
          </b>
          {/* separate items, so a Latin destination and the date never run together in right-to-left text */}
          <span className="cb-faint flex flex-wrap gap-x-2 text-xs">
            <span>
              <bdi>{t("pointsTo", { destination: link.destination.label })}</bdi>
            </span>
            <time dateTime={link.createdAt}>{fmt.day(link.createdAt)}</time>
          </span>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {/* the link itself, as text: it can always be selected and copied by hand */}
            <code className="cb-well max-w-full truncate rounded-lg px-2 py-1 text-[12px]" dir="ltr">
              {link.url}
            </code>
            <button type="button" className="m-btn m-btn-quiet h-8 px-3 text-[12.5px]" onClick={() => onCopy(link)}>
              <Copy size={13} aria-hidden="true" />
              {t("copy")}
              <span className="sr-only">: {link.name}</span>
            </button>
          </div>
          <span className="text-[12px] lg:hidden">
            <Status link={link} />
          </span>
          {/* below md the clicks and sign-ups columns are hidden: each link's own counts are shown here instead */}
          <dl className="flex flex-wrap gap-x-4 gap-y-0.5 text-[12px] md:hidden">
            <div className="flex items-baseline gap-1.5">
              <dt className="cb-faint">{t("colClicks")}</dt>
              <dd>
                <FigureValue performance={link.performance} pick="clicks" />
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt className="cb-faint">{t("colSignUps")}</dt>
              <dd>
                <FigureValue performance={link.performance} pick="signUps" />
              </dd>
            </div>
          </dl>
        </div>
      </td>
      <td className="px-3.5 py-3 whitespace-nowrap max-lg:hidden">
        <Status link={link} />
      </td>
      <Figure performance={link.performance} pick="clicks" className="max-md:hidden" />
      <Figure performance={link.performance} pick="signUps" className="max-md:hidden" />
      <Figure performance={link.performance} pick="conversions" className="pe-5 max-sm:pe-4" />
    </tr>
  );
}

/** Active, or paused by Melp; always in words. */
function Status({ link }: Readonly<{ link: AffiliateLink }>) {
  const t = useTranslations("Affiliates");
  const dot = link.status === "active" ? "var(--cb-up)" : "var(--cb-warn)";
  return (
    <span className="inline-flex items-center gap-1.5 font-medium whitespace-nowrap">
      <span className="h-2 w-2 flex-none rounded-full" style={{ background: dot }} aria-hidden="true" />
      {t(`status_${link.status}`)}
    </span>
  );
}

type Pick = "clicks" | "signUps" | "conversions";

/** One count, or why there is none: never a zero that wasn't measured. */
function FigureValue({ performance, pick }: Readonly<{ performance: LinkPerformance; pick: Pick }>) {
  const t = useTranslations("Affiliates");
  const locale = useLocale();
  if (performance.state === "ready")
    return (
      <span className="font-semibold tabular-nums">{new Intl.NumberFormat(locale).format(performance[pick])}</span>
    );
  if (performance.state === "pending") return <span className="cb-faint text-[12px]">{t("figuresPending")}</span>;
  return <span className="text-[12px] font-semibold text-(--cb-down)">{t("figuresFailed")}</span>;
}

function Figure({
  performance,
  pick,
  className,
}: Readonly<{ performance: LinkPerformance; pick: Pick; className: string }>) {
  return (
    <td className={`px-3.5 py-3 text-end whitespace-nowrap ${className}`}>
      <FigureValue performance={performance} pick={pick} />
    </td>
  );
}
