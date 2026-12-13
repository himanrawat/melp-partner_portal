"use client";

import { motion } from "motion/react";
import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import type { ActionItem, ActionKind, ActionModule, ActionOwner, ActionsResponse } from "@melp/contracts/draft";
import { Link } from "../../../i18n/navigation";
import { Land } from "../../corbel/components/land";
import { EXPO } from "../../corbel/lib/motion";
import { useDateFormat } from "../../../component/format/use-date-format";
import { RetryButton } from "../../../component/state/retry-button";
import { StatePanel } from "../../../component/state/state-panel";
import { HREF, PAYOUT_DETAILS_HREF, hasOnboarding, type PageId, type PartnerRole } from "../../shell/nav";
import { orderActions } from "./order";

/**
 * What the Action Center shows. `ready` with `data: null` means there is no
 * actions source (an API without GET /actions): an explained empty state,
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
  /** Grid placement; full width by default. */
  className?: string;
  onRetry?: () => void;
  /**
   * While the partner is joining, an empty list should not say "all caught up":
   * "setup" points at the setup card when there is a step they can start,
   * "waiting" says Melp has the next move.
   */
  emptyContext?: EmptyContext;
}>;

export type EmptyContext = "default" | "setup" | "waiting";

const KINDS: readonly ActionKind[] = ["required", "waiting", "recommended"];
const HEADING_ID = "home-actions";
/** The Action Center card, for in-page links to it (Home's key figures). */
export const ACTION_CENTER_ID = "home-actions-card";

/** Home's Action Center: what needs the partner, what waits on Melp, and what is suggested. */
export function ActionCenter({
  state,
  role,
  pages,
  i = 0,
  className = "col-span-12",
  onRetry,
  emptyContext = "default",
}: Props) {
  const t = useTranslations("Actions");
  return (
    <Land
      i={i}
      id={ACTION_CENTER_ID}
      className={`cb-pane scroll-mt-24 p-5 max-sm:p-4 ${className}`}
      aria-labelledby={HEADING_ID}
    >
      <header className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id={HEADING_ID} className="text-[17px] font-semibold tracking-[-0.015em]">
            {t("title")}
          </h2>
          <p className="cb-faint text-[12.5px]">{t("subtitle")}</p>
        </div>
        <Freshness state={state} />
      </header>
      <Body state={state} role={role} pages={pages} onRetry={onRetry} emptyContext={emptyContext} />
    </Land>
  );
}

function Freshness({ state }: Readonly<{ state: ActionsState }>) {
  const t = useTranslations("Actions");
  const fmt = useDateFormat();
  if (state.status !== "ready" || state.data === null) return null;
  const { refreshedAt } = state.data;
  return (
    <p className="cb-faint text-[12px]">
      <time dateTime={refreshedAt}>{t("refreshed", { time: fmt.moment(refreshedAt) })}</time>
    </p>
  );
}

function Body({
  state,
  role,
  pages,
  onRetry,
  emptyContext,
}: Readonly<{
  state: ActionsState;
  role: PartnerRole;
  pages: readonly PageId[];
  onRetry?: () => void;
  emptyContext: EmptyContext;
}>) {
  if (state.status === "loading") return <Skeleton />;
  if (state.status === "error") return <Unavailable lastRefreshedAt={state.lastRefreshedAt} onRetry={onRetry} />;
  if (state.data === null || state.data.items.length === 0)
    return <Empty copy={emptyCopy(state.data !== null, emptyContext)} />;
  return <Groups items={orderActions(state.data.items, role)} pages={pages} role={role} />;
}

function Groups({
  items,
  pages,
  role,
}: Readonly<{ items: readonly ActionItem[]; pages: readonly PageId[]; role: PartnerRole }>) {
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
            <h3
              id={id}
              className="cb-faint mb-1 flex items-center gap-2 text-[11.5px] font-bold tracking-[0.12em] uppercase"
            >
              {t(`kind_${kind}`)}
              <span className="cb-well rounded-full px-2 py-px text-[11px] tracking-normal">
                {t("count", { count: group.length })}
              </span>
            </h3>
            <ul className="grid">
              {group.map((item) => (
                <Row
                  key={item.id}
                  item={item}
                  target={targetOf(item.module, pages, role)}
                  delay={0.25 + (position.get(item.id) ?? 0) * 0.05}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** Message arguments each action type's title and body use. */
function argsOf(item: ActionItem, day: (iso: string) => string): Record<string, string | number> {
  switch (item.type) {
    case "deals.terms_changed":
      return { ruleKind: item.params.ruleKind, date: day(item.params.effectiveFrom) };
    case "deals.protection_expiring":
    case "deals.awaiting_decision":
      return { customer: item.params.customer };
    case "enablement.training_incomplete":
      return { people: item.params.people };
    default:
      return {};
  }
}

type Target = Readonly<{ href: ComponentProps<typeof Link>["href"]; section: PageId }>;

/** Where an action opens: its module's page, or for onboarding the payout details in Settings (ADR 0013). Null when this member cannot open it. */
function targetOf(module: ActionModule, pages: readonly PageId[], role: PartnerRole): Target | null {
  if (module === "onboarding") return hasOnboarding(role) ? { href: PAYOUT_DETAILS_HREF, section: "settings" } : null;
  const page = pages.find((p) => p === module);
  return page ? { href: HREF[page], section: page } : null;
}

function Row({ item, target, delay }: Readonly<{ item: ActionItem; target: Target | null; delay: number }>) {
  const t = useTranslations("Actions");
  const tNav = useTranslations("Nav");
  const fmt = useDateFormat();
  const args = argsOf(item, fmt.day);
  const dueKey = item.kind === "waiting" ? "expected" : "due";
  return (
    <motion.li
      className={`-mx-2 grid grid-cols-[1fr_auto] items-start gap-x-4 gap-y-2 rounded-2xl border-t border-(--cb-line) px-2 py-3.5 first:border-t-0 max-sm:grid-cols-1 ${item.kind === "required" ? "bg-(--cb-surface-2)" : ""}`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: EXPO, delay }}
    >
      <div className="min-w-0">
        <h4 className="text-[14px] font-semibold wrap-break-word" dir="auto">
          {t(`${item.type}.title`, args)}
        </h4>
        <p className="cb-muted mt-0.5 text-[12.5px] leading-relaxed">{t(`${item.type}.body`, args)}</p>
        <p className="cb-faint mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[12px]">
          <span>
            <Owner owner={item.owner} />
          </span>
          {item.dueAt && (
            <span>
              <time dateTime={item.dueAt}>{t(dueKey, { date: fmt.day(item.dueAt) })}</time>
            </span>
          )}
        </p>
      </div>
      {target ? (
        <Link
          href={target.href}
          className="inline-flex items-center gap-1 self-center text-[12.5px] font-semibold whitespace-nowrap underline decoration-(--cb-line-2) underline-offset-[3px]"
        >
          {t("open", { section: tNav(target.section) })}
          <ChevronRight size={15} className="rtl:-scale-x-100" aria-hidden="true" />
        </Link>
      ) : (
        <span className="cb-well cb-faint self-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap">
          {t("comingSoon")}
        </span>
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

type EmptyCopy = Readonly<{
  title: "emptyTitle" | "notConnectedTitle" | "emptySetupTitle" | "emptyWaitingTitle";
  body: "emptyBody" | "notConnectedBody" | "emptySetupBody" | "emptyWaitingBody";
}>;

function emptyCopy(connected: boolean, context: EmptyContext): EmptyCopy {
  if (!connected) return { title: "notConnectedTitle", body: "notConnectedBody" };
  switch (context) {
    case "setup":
      return { title: "emptySetupTitle", body: "emptySetupBody" };
    case "waiting":
      return { title: "emptyWaitingTitle", body: "emptyWaitingBody" };
    case "default":
      break;
  }
  return { title: "emptyTitle", body: "emptyBody" };
}

function Empty({ copy }: Readonly<{ copy: EmptyCopy }>) {
  const t = useTranslations("Actions");
  return (
    <StatePanel
      kind="empty"
      size="compact"
      headingLevel={3}
      className="py-2"
      title={t(copy.title)}
      description={t(copy.body)}
    />
  );
}

function Unavailable({ lastRefreshedAt, onRetry }: Readonly<{ lastRefreshedAt: string | null; onRetry?: () => void }>) {
  const t = useTranslations("Actions");
  const tCommon = useTranslations("Common");
  const fmt = useDateFormat();
  return (
    <StatePanel
      kind="loadFailed"
      size="compact"

      headingLevel={3}
      live
      className="py-2"
      title={t("errorTitle")}
      description={t("errorBody")}
      actions={onRetry ? <RetryButton label={tCommon("retry")} onRetry={onRetry} /> : undefined}
      detail={
        lastRefreshedAt === null ? (
          t("neverRefreshed")
        ) : (
          <time dateTime={lastRefreshedAt}>{t("lastRefresh", { time: fmt.moment(lastRefreshedAt) })}</time>
        )
      }
    />
  );
}

const SKELETON_ROWS = ["a", "b", "c"] as const;

function Skeleton() {
  const t = useTranslations("Actions");
  return (
    <div>
      <p className="sr-only" role="status">
        {t("loading")}
      </p>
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
