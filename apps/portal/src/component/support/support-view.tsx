"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { SupportCase, SupportCasesResponse, SupportContact } from "@melp/contracts/draft";
import { Count } from "../../components/corbel/components/count";
import { Land } from "../../components/corbel/components/land";
import { EXPO } from "../../components/corbel/lib/motion";
import { useReturnFocus } from "../layout/use-return-focus";
import { RetryButton } from "../state/retry-button";
import { StatePanel } from "../state/state-panel";
import { CaseForm } from "./case-form";
import { EMPTY_DRAFT, hasDraft, type CaseDraft } from "./case-fields";
import { CaseSheet } from "./case-sheet";
import { CaseTable } from "./case-table";
import type { SupportApi } from "./support-api";
import { useFocusRecovery } from "../layout/use-focus-recovery";
import { addCase, caseTotals, listFailureKey, nextListFailure, type FailureKey } from "./support-model";
import { ContactCard, Freshness, HEADING, Placeholder } from "./support-parts";

export type SupportViewProps = Readonly<{
  /** null: no support source yet (before backend phase B-11); the page says how to reach Melp meanwhile. */
  api: SupportApi | null;
}>;

/** Support (docs/PHASES.md, UI-11). */
export function SupportView({ api }: SupportViewProps) {
  if (api === null) return <NotConnected />;
  return <Connected api={api} />;
}

type Read =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; data: SupportCasesResponse }>
  | Readonly<{ status: "failed"; failure: FailureKey }>;

function Connected({ api }: Readonly<{ api: SupportApi }>) {
  const t = useTranslations("Support");
  const tCommon = useTranslations("Common");
  const [read, setRead] = useState<Read>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [composing, setComposing] = useState(false);
  /* the unsent case: kept when the sheet closes or a send fails, cleared once Melp has it */
  const [draft, setDraft] = useState<CaseDraft>(EMPTY_DRAFT);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sent, setSent] = useState<SupportCase | null>(null);
  /* each read or lost access starts a generation; an older read's answer is dropped */
  const generation = useRef(0);
  const lastFailure = useRef<FailureKey | null>(null);
  useFocusRecovery(HEADING.cases);

  useEffect(() => {
    generation.current += 1;
    const mine = generation.current;
    void api.cases().then((result) => {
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
    requestAnimationFrame(() => document.getElementById(HEADING.cases)?.focus());
  };
  /** The session ended or access was withdrawn while sending: no case stays on screen; the draft is kept for later. */
  const onAccessLost = (failure: FailureKey) => {
    generation.current += 1;
    lastFailure.current = failure;
    setComposing(false);
    setOpenId(null);
    setSent(null);
    setRead({ status: "failed", failure });
  };
  const { focusAfterClose, returnFocusTo } = useReturnFocus();
  const closeForm = useCallback(() => setComposing(false), []);
  const closeCase = useCallback(() => setOpenId(null), []);
  /** The new case goes first, the draft is cleared, and the list heading takes focus with the confirmation. */
  const onCreated = (item: SupportCase) => {
    setRead((r) =>
      r.status === "ready" ? { status: "ready", data: { ...r.data, items: addCase(r.data.items, item) } } : r,
    );
    setDraft(EMPTY_DRAFT);
    setComposing(false);
    setSent(item);
    // once the sheet has gone, so the confirmation is read from the list it belongs to
    focusAfterClose(HEADING.cases);
  };

  if (read.status === "loading") return <Placeholder label={t("loading")} />;
  if (read.status === "failed") {
    const kind = read.failure === "failSession" || read.failure === "failDenied" ? "noAccess" : "loadFailed";
    return (
      <Land immediate className="cb-pane grid max-w-3xl gap-4 p-6 max-sm:p-5" aria-labelledby={HEADING.cases}>
        <StatePanel
          kind={kind}
          live
          headingId={HEADING.cases}
          focusableHeading
          title={t("failedTitle")}
          description={t(read.failure)}
          actions={<RetryButton label={tCommon("retry")} onRetry={retry} />}
        />
        <p className="cb-muted text-[13px] leading-relaxed">{t("failedContact")}</p>
      </Land>
    );
  }

  const data = read.data;
  const drafting = hasDraft(draft);
  const create = data.canCreate ? (
    <button
      type="button"
      className="m-btn m-btn-primary"
      onClick={() => {
        setSent(null);
        setComposing(true);
      }}
    >
      <Plus size={15} aria-hidden="true" />
      {drafting ? t("continueDraft") : t("newCase")}
    </button>
  ) : null;
  const openCase = data.items.find((c) => c.id === openId) ?? null;

  return (
    <div className="flex flex-col gap-4 max-sm:gap-3">
      {data.items.length > 0 && <Figures items={data.items} contact={data.contact} />}
      <p role="status" className="text-[13px] font-semibold empty:hidden">
        {sent === null ? "" : t("sentNow", { ref: sent.reference })}
      </p>
      <div className="grid items-start gap-4 max-sm:gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
        <Land i={4} className="cb-pane min-w-0 p-5 max-sm:p-4" aria-labelledby={HEADING.cases}>
          {data.items.length === 0 ? (
            <StatePanel
              kind="empty"
              headingId={HEADING.cases}
              focusableHeading
              title={t("noCasesTitle")}
              description={data.canCreate ? t("noCasesBody") : t("noCasesCannotCreate")}
              actions={create ?? undefined}
            />
          ) : (
            <div className="grid gap-3">
              <header className="flex flex-wrap items-center justify-between gap-3">
                <div className="grid gap-0.5">
                  {/* tabIndex -1: focus moves here after a case is sent or the list is read again; it is not a tab stop */}
                  <h2 id={HEADING.cases} tabIndex={-1} className="text-[15px] font-semibold">
                    {t("casesTitle", { count: data.items.length })}
                  </h2>
                  <Freshness at={data.refreshedAt} />
                </div>
                {create}
              </header>
              {drafting && !composing && <p className="cb-muted text-[12.5px]">{t("draftKept")}</p>}
              <CaseTable items={data.items} onOpen={setOpenId} />
            </div>
          )}
        </Land>
        <Land i={5} as="div" className="min-w-0">
          <ContactCard contact={data.contact} />
        </Land>
      </div>
      <CaseSheet item={openCase} contact={data.contact} onClose={closeCase} />
      <CaseForm
        open={composing}
        draft={draft}
        onDraftChange={setDraft}
        contact={data.contact}
        onSubmit={api.create}
        onCreated={onCreated}
        onAccessLost={onAccessLost}
        onClose={closeForm}
        returnFocusTo={returnFocusTo}
      />
    </div>
  );
}

type Figure = Readonly<{ id: string; label: string; meta: string; value: number | null }>;

/** Counts from the case list, and Melp's first-reply target; a dash when none is published. */
function Figures({ items, contact }: Readonly<{ items: readonly SupportCase[]; contact: SupportContact }>) {
  const t = useTranslations("Support");
  const locale = useLocale();
  const format = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(n));
  const totals = caseTotals(items);
  const figures: readonly Figure[] = [
    { id: "withMelp", label: t("figure_withMelp"), meta: t("figure_withMelpMeta"), value: totals.withMelp },
    { id: "waiting", label: t("figure_waiting"), meta: t("figure_waitingMeta"), value: totals.waiting },
    { id: "done", label: t("figure_done"), meta: t("figure_doneMeta", { total: items.length }), value: totals.done },
    {
      id: "firstReply",
      label: t("figure_firstReply"),
      meta: contact.firstReplyHours === null ? t("firstReplyNone") : t("figure_firstReplyMeta"),
      value: contact.firstReplyHours,
    },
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
          <p className="cb-faint text-[12.5px] leading-snug">{f.meta}</p>
        </motion.div>
      ))}
    </section>
  );
}

/** Before B-11: what the page will hold, and how to reach Melp meanwhile. No case is shown. */
function NotConnected() {
  const t = useTranslations("Support");
  return (
    <Land i={1} className="mx-auto grid w-full max-w-3xl gap-4 py-6" aria-labelledby={HEADING.page}>
      <StatePanel kind="empty" headingId={HEADING.page} title={t("notConnectedTitle")} description={t("whatItHolds")} />
      <p className="text-center text-[13.5px] leading-relaxed">{t("notConnectedBody")}</p>
    </Land>
  );
}
