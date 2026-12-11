"use client";

import { motion } from "motion/react";
import { ArrowUpRight, CircleAlert, Inbox, RotateCw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ActionItem, ActionKind, ActionOwner, ActionsResponse } from "@melp/contracts/draft";
import { Link } from "../../../i18n/navigation";
import { Land } from "../../corbel/components/land";
import { EXPO } from "../../corbel/lib/motion";
import { useMounted } from "../../shared/hooks";
import { HREF, type PageId, type PartnerRole } from "../../shell/nav";
import { orderActions } from "./order";

/**
 * What the Action Center shows. `ready` with `data: null` means there is no
 * actions source yet (before backend phase B-1): an explained empty state,
 * never sample items. `error` keeps the last successful refresh, if any.
 */
export type ActionsState =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; data: ActionsResponse | null }>
  | Readonly<{ status: "error"; lastRefreshedAt: string | null }>;

type Props = Readonly<{
  state: ActionsState;
  role: PartnerRole;
  /** Pages this member can open; an action whose module is not among them shows no link. */
  pages: readonly PageId[];
  /** Entrance order for the Land animation. */
  i?: number;
  onRetry?: () => void;
}>;

const KINDS: readonly ActionKind[] = ["required", "waiting", "recommended"];
const HEADING_ID = "home-actions";

/**
 * Dates are formatted in UTC on the server and on the first client render
 * (no time zone is configured for next-intl), then in the reader's own zone
 * once mounted, so the server and client markup always match.
 */
function useDateFormat() {
  const locale = useLocale();
  const local = useMounted();
  const zone = local ? undefined : "UTC";
  return {
    day: (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: zone }).format(new Date(iso)),
    moment: (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: zone }).format(new Date(iso)),
  };
}

/** Home's Action Center: what needs the partner, what waits on Melp, and what is suggested. */
export function ActionCenter({ state, role, pages, i = 0, onRetry }: Props) {
  const t = useTranslations("Actions");
  return (
    <Land i={i} className="cb-pane col-span-12 p-5 max-sm:p-4" aria-labelledby={HEADING_ID}>
      <header className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id={HEADING_ID} className="text-[17px] font-semibold tracking-[-0.015em]">{t("title")}</h2>
          <p className="cb-faint text-[12.5px]">{t("subtitle")}</p>
        </div>
        <Freshness state={state} />
      </header>
      <Body state={state} role={role} pages={pages} onRetry={onRetry} />
    </Land>
  );
}

function Freshness({ state }: Readonly<{ state: ActionsState }>) {
  const t = useTranslations("Actions");
  const fmt = useDateFormat();
  if (state.status !== "ready" || state.data === null) return null;
  const { refreshedAt } = state.data;
  return <p className="cb-faint text-[12px]"><time dateTime={refreshedAt}>{t("refreshed", { time: fmt.moment(refreshedAt) })}</time></p>;
}

function Body({ state, role, pages, onRetry }: Readonly<{ state: ActionsState; role: PartnerRole; pages: readonly PageId[]; onRetry?: () => void }>) {
  if (state.status === "loading") return <Skeleton />;
  if (state.status === "error") return <Unavailable lastRefreshedAt={state.lastRefreshedAt} onRetry={onRetry} />;
  if (state.data === null || state.data.items.length === 0) return <Empty connected={state.data !== null} />;
  return <Groups items={orderActions(state.data.items, role)} pages={pages} />;
}

function Groups({ items, pages }: Readonly<{ items: readonly ActionItem[]; pages: readonly PageId[] }>) {
  const t = useTranslations("Actions");
  // items are ordered by kind first, so list position is also reading order
  const position = new Map(items.map((a, n) => [a.id, n]));
  return (
    <div className="grid gap-5">
      {KINDS.map((kind) => {
        const group = items.filter((a) => a.kind === kind);
        if (group.length === 0) return null;
        const id = `${HEADING_ID}-${kind}`;
        return (
          <section key={kind} aria-labelledby={id}>
            <h3 id={id} className="cb-faint mb-1 flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.12em]">
              {t(`kind_${kind}`)}<span className="cb-well rounded-full px-2 py-px text-[11px] tracking-normal">{t("count", { count: group.length })}</span>
            </h3>
            <ul className="grid">
              {group.map((item) => <Row key={item.id} item={item} pages={pages} delay={0.25 + (position.get(item.id) ?? 0) * 0.05} />)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** Message arguments each action type's title and body use. */
function argsOf(item: ActionItem): Record<string, string | number> {
  switch (item.type) {
    case "deals.protection_expiring":
    case "deals.awaiting_decision":
      return { customer: item.params.customer };
    case "enablement.training_incomplete":
      return { people: item.params.people };
    default:
      return {};
  }
}

function Row({ item, pages, delay }: Readonly<{ item: ActionItem; pages: readonly PageId[]; delay: number }>) {
  const t = useTranslations("Actions");
  const tNav = useTranslations("Nav");
  const fmt = useDateFormat();
  const args = argsOf(item);
  const page = pages.find((p) => p === item.module);
  const dueKey = item.kind === "waiting" ? "expected" : "due";
  return (
    <motion.li
      className={`-mx-2 grid grid-cols-[1fr_auto] items-start gap-x-4 gap-y-2 rounded-2xl border-t border-(--cb-line) px-2 py-3.5 first:border-t-0 max-sm:grid-cols-1 ${item.kind === "required" ? "bg-(--cb-surface-2)" : ""}`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: EXPO, delay }}
    >
      <div className="min-w-0">
        <h4 className="wrap-break-word text-[14px] font-semibold" dir="auto">{t(`${item.type}.title`, args)}</h4>
        <p className="cb-muted mt-0.5 text-[12.5px] leading-relaxed">{t(`${item.type}.body`, args)}</p>
        <p className="cb-faint mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[12px]">
          <span><Owner owner={item.owner} /></span>
          {item.dueAt && <span><time dateTime={item.dueAt}>{t(dueKey, { date: fmt.day(item.dueAt) })}</time></span>}
        </p>
      </div>
      {page ? (
        <Link href={HREF[page]} className="inline-flex items-center gap-1 self-center whitespace-nowrap text-[12.5px] font-semibold underline decoration-(--cb-line-2) underline-offset-[3px]">
          {t("open", { section: tNav(page) })}<ArrowUpRight size={14} className="rtl:-scale-x-100" aria-hidden="true" />
        </Link>
      ) : (
        <span className="cb-well cb-faint self-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold">{t("comingSoon")}</span>
      )}
    </motion.li>
  );
}

function Owner({ owner }: Readonly<{ owner: ActionOwner }>) {
  const t = useTranslations("Actions");
  const tRoles = useTranslations("Roles");
  switch (owner.kind) {
    case "you":
      return t("ownerYou");
    case "role":
      return t("ownerRole", { role: tRoles(owner.role) });
    case "melp":
      return owner.name === null ? t("ownerMelp") : t("ownerMelpNamed", { name: owner.name });
  }
}

function Empty({ connected }: Readonly<{ connected: boolean }>) {
  const t = useTranslations("Actions");
  return (
    <div className="flex items-start gap-3 py-2">
      <span className="cb-well grid h-10 w-10 flex-none place-items-center rounded-xl"><Inbox size={19} strokeWidth={1.6} aria-hidden="true" /></span>
      <div>
        <h3 className="text-[14px] font-semibold">{t("emptyTitle")}</h3>
        <p className="cb-muted mt-0.5 text-[12.5px] leading-relaxed">{t(connected ? "emptyBody" : "notConnectedBody")}</p>
      </div>
    </div>
  );
}

function Unavailable({ lastRefreshedAt, onRetry }: Readonly<{ lastRefreshedAt: string | null; onRetry?: () => void }>) {
  const t = useTranslations("Actions");
  const tCommon = useTranslations("Common");
  const fmt = useDateFormat();
  return (
    <div role="status" className="flex flex-wrap items-start gap-3 py-2">
      <span className="cb-well grid h-10 w-10 flex-none place-items-center rounded-xl text-(--m-red-700)"><CircleAlert size={19} strokeWidth={1.6} aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <h3 className="text-[14px] font-semibold">{t("errorTitle")}</h3>
        <p className="cb-muted mt-0.5 text-[12.5px] leading-relaxed">{t("errorBody")}</p>
        <p className="cb-faint mt-1.5 text-[12px]">
          {lastRefreshedAt === null
            ? t("neverRefreshed")
            : <time dateTime={lastRefreshedAt}>{t("lastRefresh", { time: fmt.moment(lastRefreshedAt) })}</time>}
        </p>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-1.5 self-center rounded-full px-3 py-1.5 text-[12.5px] font-semibold shadow-[inset_0_0_0_1px_var(--cb-line-2)]">
          <RotateCw size={14} aria-hidden="true" />{tCommon("retry")}
        </button>
      )}
    </div>
  );
}

const SKELETON_ROWS = ["a", "b", "c"] as const;

function Skeleton() {
  const t = useTranslations("Actions");
  return (
    <div>
      <p className="sr-only" role="status">{t("loading")}</p>
      <ul className="grid" aria-hidden="true">
        {SKELETON_ROWS.map((id) => (
          <li key={id} className="grid gap-2 border-t border-(--cb-line) py-4 first:border-t-0">
            <span className="cb-well h-3.5 w-2/5 animate-pulse rounded-full motion-reduce:animate-none" />
            <span className="cb-well h-3 w-3/4 animate-pulse rounded-full motion-reduce:animate-none" />
          </li>
        ))}
      </ul>
    </div>
  );
}
