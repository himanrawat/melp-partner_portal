"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { AffiliateIneligibleReason, AffiliateLink, AffiliateLinksResponse } from "@melp/contracts/draft";
import { Count } from "../../components/corbel/components/count";
import { Land } from "../../components/corbel/components/land";
import { EXPO } from "../../components/corbel/lib/motion";
import { useReturnFocus } from "../layout/use-return-focus";
import { RetryButton } from "../state/retry-button";
import { StatePanel } from "../state/state-panel";
import type { StateKind } from "../state/state-kind";
import type { AffiliatesApi } from "./affiliates-api";
import { useFocusRecovery } from "../layout/use-focus-recovery";
import { addLink, linkTotals, listFailureKey, nextListFailure, type FailureKey } from "./affiliates-model";
import { Freshness, HEADING, LinkFlow, Placeholder } from "./affiliates-parts";
import { copyText } from "./copy-text";
import { LinkForm } from "./link-form";
import { LinkTable } from "./link-table";

export type AffiliatesViewProps = Readonly<{
  /** null: no affiliate source yet (before backend phase B-10); the page explains how links work and shows none. */
  api: AffiliatesApi | null;
  /** Copies text; resolves false when the browser refuses. Replaceable so the preview can show a failed copy. */
  copy?: (text: string) => Promise<boolean>;
}>;

/** Affiliate links (docs/PHASES.md, UI-10). */
export function AffiliatesView({ api, copy = copyText }: AffiliatesViewProps) {
  if (api === null) return <NotConnected />;
  return <Connected api={api} copy={copy} />;
}

type Read =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; data: AffiliateLinksResponse }>
  | Readonly<{ status: "failed"; failure: FailureKey }>;

/** What the last copy did: announced, and on failure the link offered to copy by hand. */
type CopyOutcome =
  | Readonly<{ kind: "copied"; link: AffiliateLink }>
  | Readonly<{ kind: "failed"; link: AffiliateLink }>
  | Readonly<{ kind: "created"; link: AffiliateLink }>;

function Connected({ api, copy }: Readonly<{ api: AffiliatesApi; copy: (text: string) => Promise<boolean> }>) {
  const t = useTranslations("Affiliates");
  const tCommon = useTranslations("Common");
  const [read, setRead] = useState<Read>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [creating, setCreating] = useState(false);
  const [outcome, setOutcome] = useState<CopyOutcome | null>(null);
  /* each read or lost access starts a generation; an older read's answer is dropped */
  const generation = useRef(0);
  const lastFailure = useRef<FailureKey | null>(null);
  /* copies run one after another, so the clipboard ends with the last link asked for; only that copy is announced */
  const lastCopy = useRef(0);
  const copyQueue = useRef<Promise<unknown>>(Promise.resolve());
  useFocusRecovery(HEADING.links);

  useEffect(() => {
    generation.current += 1;
    const mine = generation.current;
    void api.links().then((result) => {
      if (generation.current !== mine) return;
      if (result.kind === "ok") {
        lastFailure.current = null;
        setRead({ status: "ready", data: result.data });
        return;
      }
      // a lost session or access stays in force until a read succeeds, even if a retry then meets an outage
      lastFailure.current = nextListFailure(lastFailure.current, listFailureKey(result));
      setRead({ status: "failed", failure: lastFailure.current });
    });
    return () => {
      generation.current += 1;
    };
  }, [api, attempt]);

  const retry = () => {
    setRead({ status: "loading" });
    setAttempt((n) => n + 1);
    // after the loading state replaces the failed one; focus then follows the heading as it loads
    requestAnimationFrame(() => document.getElementById(HEADING.links)?.focus());
  };
  const closeForm = useCallback(() => setCreating(false), []);
  const onCopy = async (link: AffiliateLink) => {
    lastCopy.current += 1;
    const mine = lastCopy.current;
    setOutcome(null);
    const write = copyQueue.current.then(() => copy(link.url));
    copyQueue.current = write.catch(() => undefined);
    const ok = await write.catch(() => false);
    if (lastCopy.current !== mine) return;
    setOutcome({ kind: ok ? "copied" : "failed", link });
  };
  /** The session ended or access was withdrawn while creating: no link or Copy button stays on screen. */
  const onAccessLost = (failure: FailureKey) => {
    generation.current += 1;
    // a copy still in flight belongs to the access that was lost: its result is dropped
    lastCopy.current += 1;
    lastFailure.current = failure;
    setCreating(false);
    setOutcome(null);
    setRead({ status: "failed", failure });
  };
  const { focusAfterClose, returnFocusTo } = useReturnFocus();
  /** The new link goes first, the sheet closes and the list heading takes focus, with the link ready to copy. */
  const onCreated = (link: AffiliateLink) => {
    setRead((r) =>
      r.status === "ready" ? { status: "ready", data: { ...r.data, items: addLink(r.data.items, link) } } : r,
    );
    setCreating(false);
    setOutcome({ kind: "created", link });
    // once the sheet has gone, so the confirmation is read from the list it belongs to
    focusAfterClose(HEADING.links);
  };

  if (read.status === "loading") return <Placeholder label={t("loading")} />;
  if (read.status === "failed") {
    const kind = read.failure === "failSession" || read.failure === "failDenied" ? "noAccess" : "loadFailed";
    return (
      <Land immediate className="cb-pane max-w-3xl p-6 max-sm:p-5" aria-labelledby={HEADING.links}>
        <StatePanel
          kind={kind}
          live
          headingId={HEADING.links}
          focusableHeading
          title={t("failedTitle")}
          description={t(read.failure)}
          actions={<RetryButton label={tCommon("retry")} onRetry={retry} />}
        />
      </Land>
    );
  }

  const data = read.data;
  if (!data.eligibility.eligible) return <Ineligible reason={data.eligibility.reason} />;
  const windowDays = data.attribution?.windowDays ?? null;
  const create = data.canCreate ? (
    <button
      type="button"
      className="m-btn m-btn-primary"
      onClick={() => {
        setOutcome(null);
        setCreating(true);
      }}
    >
      <Plus size={15} aria-hidden="true" />
      {t("createLink")}
    </button>
  ) : null;

  return (
    <div className="flex flex-col gap-4 max-sm:gap-3">
      {data.items.length > 0 && <Figures items={data.items} />}
      <Attribution windowDays={windowDays} />
      <CopyFeedback outcome={outcome} />
      <Land i={4} className="cb-pane min-w-0 p-5 max-sm:p-4" aria-labelledby={HEADING.links}>
        {data.items.length === 0 ? (
          <div className="grid gap-6">
            <StatePanel
              kind="empty"
              headingId={HEADING.links}
              focusableHeading
              title={t("noLinksTitle")}
              description={data.canCreate ? t("noLinksBody") : t("noLinksCannotCreate")}
              actions={create ?? undefined}
            />
            <LinkFlow />
          </div>
        ) : (
          <div className="grid gap-3">
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div className="grid gap-0.5">
                {/* tabIndex -1: focus moves here after a link is created or the list is read again; it is not a tab stop */}
                <h2 id={HEADING.links} tabIndex={-1} className="text-[15px] font-semibold">
                  {t("linksTitle", { count: data.items.length })}
                </h2>
                <Freshness at={data.refreshedAt} />
              </div>
              {create}
            </header>
            <LinkTable items={data.items} onCopy={(link) => void onCopy(link)} />
          </div>
        )}
      </Land>
      <LinkForm
        open={creating}
        destinations={data.destinations}
        windowDays={windowDays}
        onSubmit={api.create}
        onCreated={onCreated}
        onAccessLost={onAccessLost}
        onClose={closeForm}
        returnFocusTo={returnFocusTo}
      />
    </div>
  );
}

/** Copied, created or a refused copy. A refused copy shows the link selected, to copy by hand. */
function CopyFeedback({ outcome }: Readonly<{ outcome: CopyOutcome | null }>) {
  const t = useTranslations("Affiliates");
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (outcome?.kind !== "failed") return;
    field.current?.focus();
    field.current?.select();
  }, [outcome]);
  if (outcome?.kind === "failed") {
    return (
      <div role="alert" className="m-alert grid gap-2 text-[13px]" data-tone="error">
        <span>{t("copyFailed", { name: outcome.link.name })}</span>
        <label className="grid gap-1">
          <span className="sr-only">{t("linkToCopy", { name: outcome.link.name })}</span>
          <input
            ref={field}
            readOnly
            className="m-input h-9 text-[13px]"
            dir="ltr"
            value={outcome.link.url}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      </div>
    );
  }
  let text = "";
  if (outcome?.kind === "copied") text = t("copied", { name: outcome.link.name });
  if (outcome?.kind === "created") text = t("createdNow", { name: outcome.link.name });
  return <output className="text-[13px] font-semibold empty:hidden">{text}</output>;
}

/** The attribution window in force, or that none is yet: then clicks are recorded but nothing is credited. */
function Attribution({ windowDays }: Readonly<{ windowDays: number | null }>) {
  const t = useTranslations("Affiliates");
  if (windowDays === null) {
    return (
      <p className="m-alert text-[13px]" data-tone="info">
        {t("noPolicy")}
      </p>
    );
  }
  return <p className="cb-muted text-[13px]">{t("policy", { days: windowDays })}</p>;
}

type Figure = Readonly<{ id: string; label: string; meta: string; value: number | null }>;

/** Figures summed over the links that have them; with none, a dash rather than a zero. */
function Figures({ items }: Readonly<{ items: readonly AffiliateLink[] }>) {
  const t = useTranslations("Affiliates");
  const locale = useLocale();
  const format = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(n));
  const totals = linkTotals(items);
  const measured = totals.counted > 0;
  const from =
    totals.counted === totals.total
      ? t("figure_fromAll")
      : t("figure_fromSome", { counted: totals.counted, total: totals.total });
  const figures: readonly Figure[] = [
    {
      id: "active",
      label: t("figure_active"),
      meta: t("figure_activeMeta", { total: totals.total }),
      value: totals.active,
    },
    { id: "clicks", label: t("figure_clicks"), meta: from, value: measured ? totals.clicks : null },
    { id: "signUps", label: t("figure_signUps"), meta: from, value: measured ? totals.signUps : null },
    { id: "conversions", label: t("figure_conversions"), meta: from, value: measured ? totals.conversions : null },
  ];
  return (
    <section aria-label={t("figuresLabel")} className="grid grid-cols-2 gap-4 max-sm:gap-2.5 xl:grid-cols-4">
      {figures.map((f, i) => (
        <motion.div
          key={f.id}
          className={`${i === 0 ? "cb-tile cb-sky" : "cb-pane"} grid min-w-0 content-start gap-1.5 rounded-[22px] px-5 py-4.5 max-sm:p-4`}
          initial={{ opacity: 0, y: 26, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.9, ease: EXPO, delay: 0.1 + i * 0.07 }}
        >
          <p className="cb-muted text-[12.5px] font-semibold">{f.label}</p>
          <p className="text-[26px] leading-[1.1] font-semibold tracking-tight max-sm:text-[22px]">
            {f.value === null ? (
              <>
                <span aria-hidden="true">–</span>
                <span className="sr-only">{t("figureUnavailable")}</span>
              </>
            ) : (
              <Count value={f.value} format={format} duration={1.1} delay={0.3} />
            )}
          </p>
          <p className="cb-faint text-[12.5px] leading-snug">{f.value === null ? t("figure_none") : f.meta}</p>
        </motion.div>
      ))}
    </section>
  );
}

const INELIGIBLE_KIND: Readonly<Record<AffiliateIneligibleReason, StateKind>> = {
  finish_onboarding: "locked",
  await_approval: "pending",
  track_not_eligible: "noAccess",
};

/** Not eligible for affiliate links: the API's reason, then how links work once eligible. */
function Ineligible({ reason }: Readonly<{ reason: AffiliateIneligibleReason }>) {
  const t = useTranslations("Affiliates");
  return (
    <Land i={1} className="cb-pane grid max-w-4xl gap-6 p-6 max-sm:p-5" aria-labelledby={HEADING.links}>
      <StatePanel
        kind={INELIGIBLE_KIND[reason]}
        headingId={HEADING.links}
        focusableHeading
        title={t("ineligibleTitle")}
        description={t(`ineligible_${reason}`)}
      />
      <LinkFlow />
    </Land>
  );
}

/** Before B-10: how affiliate links work, and that they aren't connected yet. No link or figure. */
function NotConnected() {
  const t = useTranslations("Affiliates");
  return (
    <Land i={1} className="mx-auto grid w-full max-w-4xl gap-6 py-6" aria-labelledby={HEADING.page}>
      <StatePanel kind="empty" headingId={HEADING.page} title={t("notConnectedTitle")} description={t("whatItHolds")} />
      <LinkFlow />
      <p className="text-center text-[13.5px] leading-relaxed">{t("notConnectedBody")}</p>
    </Land>
  );
}
