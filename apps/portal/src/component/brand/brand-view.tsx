"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import type { BrandAssetsResponse, BrandRequest, BrandRequestListResponse } from "@melp/contracts/draft";
import { Count } from "../../components/corbel/components/count";
import { Land } from "../../components/corbel/components/land";
import { Segmented, segmentTabId } from "../../components/corbel/components/segmented";
import { EXPO } from "../../components/corbel/lib/motion";
import type { ApiResult } from "../../lib/api/result";
import { RetryButton } from "../state/retry-button";
import { StatePanel } from "../state/state-panel";
import { AssetLibrary, RequestFlow } from "./asset-library";
import type { BrandApi } from "./brand-api";
import { useFocusRecovery } from "../layout/use-focus-recovery";
import { useReturnFocus } from "../layout/use-return-focus";
import {
  accessLost,
  closeRevised,
  listFailureKey,
  nextListFailure,
  requestCounts,
  withSent,
  type FailureKey,
} from "./brand-model";
import { HEADING, Placeholder, TAB_PANEL } from "./brand-parts";
import { RequestForm, type RequestTarget } from "./request-form";
import { RequestList } from "./request-list";
import { RequestSheet } from "./request-sheet";

export type BrandViewProps = Readonly<{
  /** null: no brand source yet (before backend phase B-9); the page explains the request flow and shows no asset. */
  api: BrandApi | null;
}>;

/** Marketing kit and brand requests (docs/PHASES.md, UI-9). */
export function BrandView({ api }: BrandViewProps) {
  if (api === null) return <NotConnected />;
  return <Connected api={api} />;
}

type Read<T> =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; data: T }>
  | Readonly<{ status: "failed"; failure: FailureKey }>;

type ReadControl<T> = Readonly<{
  state: Read<T>;
  /** A lost session or access, held through retries (loading included) until a read succeeds. */
  held: FailureKey | null;
  retry: () => void;
  fail: (failure: FailureKey) => void;
}>;

/**
 * Reads once when mounted and again on retry. Each read or failure starts a
 * new generation; an answer from an older one is dropped, so a slow read
 * can't overwrite a newer read or a lost access.
 */
function useRead<T>(read: () => Promise<ApiResult<T>>): ReadControl<T> {
  const [state, setState] = useState<Read<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  const lastFailure = useRef<FailureKey | null>(null);
  const [held, setHeld] = useState<FailureKey | null>(null);
  useEffect(() => {
    generation.current += 1;
    const mine = generation.current;
    void read().then((result) => {
      if (generation.current !== mine) return;
      if (result.kind === "ok") {
        lastFailure.current = null;
        setHeld(null);
        setState({ status: "ready", data: result.data });
        return;
      }
      // a lost session or access stays in force until a read succeeds, even if a retry then meets an outage
      lastFailure.current = nextListFailure(lastFailure.current, listFailureKey(result));
      setHeld(accessLost(lastFailure.current) ? lastFailure.current : null);
      setState({ status: "failed", failure: lastFailure.current });
    });
    return () => {
      generation.current += 1;
    };
  }, [read, attempt]);
  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);
  /* access lost elsewhere (a send or a download): show no access until a read succeeds */
  const fail = useCallback((failure: FailureKey) => {
    generation.current += 1;
    lastFailure.current = failure;
    setHeld(failure);
    setState({ status: "failed", failure });
  }, []);
  return useMemo(() => ({ state, held, retry, fail }), [state, held, retry, fail]);
}

/** While access is lost: a read that is loading again shows as loading, anything else as the lost access. */
function masked<T>(read: Read<T>, lost: FailureKey | null): Read<T> {
  if (lost === null || read.status === "loading") return read;
  return { status: "failed", failure: lost };
}

type Tab = "library" | "requests";

function Connected({ api }: Readonly<{ api: BrandApi }>) {
  const t = useTranslations("Brand");
  const assetsRead = useRead<BrandAssetsResponse>(api.assets);
  const requestsRead = useRead<BrandRequestListResponse>(api.requests);
  const [tab, setTab] = useState<Tab>("library");
  const [openId, setOpenId] = useState<string | null>(null);
  const [target, setTarget] = useState<RequestTarget | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  /* requests sent on this visit, kept until a read includes them */
  const [sentItems, setSentItems] = useState<readonly BrandRequest[]>([]);
  useFocusRecovery(tab === "library" ? HEADING.library : HEADING.requests);
  const { focusAfterClose, keepFocus, returnFocusTo } = useReturnFocus();

  /* requests revised on this visit: the API closes them for further revision, so the page does too */
  const [revised, setRevised] = useState<ReadonlySet<string>>(() => new Set());
  const requests: Read<BrandRequestListResponse> =
    requestsRead.state.status === "ready"
      ? {
          status: "ready",
          data: {
            ...requestsRead.state.data,
            items: closeRevised(withSent(requestsRead.state.data.items, sentItems), revised),
          },
        }
      : requestsRead.state;

  /* a lost session or access on either read ends the whole kit: no section, count, sheet or form stays from the other */
  /* held through a retry's loading too, so Try again never briefly shows the other section before access is checked */
  const lost = assetsRead.held ?? requestsRead.held;
  const assets = masked(assetsRead.state, lost);
  const shownRequests = masked(requests, lost);

  const closeSheet = useCallback(() => setOpenId(null), []);
  const closeForm = useCallback(() => setTarget(null), []);
  const openRequest = (id: string) => {
    setSent(null);
    setOpenId(id);
  };
  const startRequest = (assetId: string) => {
    setSent(null);
    setTarget({ assetId, revises: null });
  };
  const revise = (request: BrandRequest) => {
    // the form sheet opens as the request sheet closes: focus stays with the form
    keepFocus();
    setOpenId(null);
    setTarget({ assetId: request.assetId, revises: request });
  };
  /** The new request goes to the top of the list (even one still loading), the Requests tab opens and its heading takes focus. */
  const onSent = (request: BrandRequest) => {
    setSentItems((items) => [request, ...items.filter((r) => r.id !== request.id)]);
    const predecessor = request.revises;
    if (predecessor !== null) setRevised((ids) => new Set(ids).add(predecessor));
    setTarget(null);
    setTab("requests");
    setSent(request.reference);
    // a failed list is read again, so the new request appears with the rest instead of behind the failure
    if (requestsRead.state.status === "failed") requestsRead.retry();
    // once the form sheet has gone, so the confirmation is read from the list it belongs to
    focusAfterClose(HEADING.requests);
  };
  /*
   * When access ends, focus goes to the no-access heading in the open tab: once
   * a sheet that was open has finished closing, or at once when none was.
   */
  /* set when an action inside a sheet lost access, as that sheet is already closing by the time the effect below runs */
  const sheetClosing = useRef(false);
  const sheetOpen = target !== null || openId !== null;
  useEffect(() => {
    if (lost === null) return;
    const heading = tab === "library" ? HEADING.library : HEADING.requests;
    if (sheetOpen || sheetClosing.current) {
      sheetClosing.current = false;
      focusAfterClose(heading);
      return;
    }
    const frame = window.requestAnimationFrame(() => document.getElementById(heading)?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [lost, tab, sheetOpen, focusAfterClose]);
  /** A send met a conflict: the list is read again while the form keeps what was typed. */
  const rereadRequests = () => requestsRead.retry();
  /** The session ended or access was withdrawn mid-action: nothing the access covered stays on screen. */
  const onAccessLost = (failure: FailureKey) => {
    sheetClosing.current = sheetOpen;
    setTarget(null);
    setOpenId(null);
    setSent(null);
    setSentItems([]);
    assetsRead.fail(failure);
    requestsRead.fail(failure);
  };
  /* Try again starts afresh: nothing opened before access was lost comes back on its own */
  const startOver = () => {
    setTarget(null);
    setOpenId(null);
    setSent(null);
  };
  /* after a lost access both reads are checked again, so one section's success can't leave the other masked */
  const retryAssets = () => {
    startOver();
    assetsRead.retry();
    if (lost !== null) requestsRead.retry();
  };
  const retryRequests = () => {
    startOver();
    requestsRead.retry();
    if (lost !== null) assetsRead.retry();
  };

  const assetItems = assets.status === "ready" ? assets.data.items : [];
  const requestItems = shownRequests.status === "ready" ? shownRequests.data.items : [];
  const openRequestRecord = openId === null ? null : (requestItems.find((r) => r.id === openId) ?? null);
  const canBrowse = assetItems.some((a) => a.canRequest);
  const tabs = [
    { id: "library" as const, label: t("tab_library") },
    { id: "requests" as const, label: t("tab_requests") },
  ];
  const counts: Partial<Record<Tab, number>> = {};
  if (assets.status === "ready") counts.library = assetItems.length;
  if (shownRequests.status === "ready") counts.requests = requestItems.length;

  return (
    <div className="flex flex-col gap-4 max-sm:gap-3">
      <Figures assets={assets} requests={shownRequests} />

      <motion.div
        className="cb-noscroll -m-0.75 overflow-x-auto p-0.75"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.3 }}
      >
        <div className="min-w-max">
          <Segmented
            tabs
            panelId={TAB_PANEL}
            label={t("tabsLabel")}
            items={tabs}
            value={tab}
            onChange={setTab}
            counts={counts}
          />
        </div>
      </motion.div>

      <output className="text-[13px] font-semibold empty:hidden">
        {sent === null || lost !== null ? "" : t("sentNow", { ref: sent })}
      </output>

      <Land
        i={4}
        id={TAB_PANEL}
        role="tabpanel"
        aria-labelledby={segmentTabId(TAB_PANEL, tab)}
        className="cb-pane min-w-0 p-5 max-sm:p-4"
      >
        {tab === "library" && (
          <LibraryPanel
            read={assets}
            onRetry={retryAssets}
            onRequest={startRequest}
            downloadLink={api.downloadLink}
            onAccessLost={onAccessLost}
          />
        )}
        {tab === "requests" && (
          <RequestsPanel
            read={shownRequests}
            onRetry={retryRequests}
            onOpen={openRequest}
            onBrowse={canBrowse ? () => setTab("library") : null}
          />
        )}
      </Land>

      <RequestSheet
        request={lost === null ? openRequestRecord : null}
        cleared={lost !== null}
        onClose={closeSheet}
        onRevise={revise}
        returnFocusTo={returnFocusTo}
      />
      <RequestForm
        target={lost === null ? target : null}
        cleared={lost !== null}
        assets={assetItems}
        onSubmit={api.submit}
        onSent={onSent}
        onAccessLost={onAccessLost}
        onConflict={rereadRequests}
        onClose={closeForm}
        returnFocusTo={returnFocusTo}
      />
    </div>
  );
}

function LibraryPanel({
  read,
  onRetry,
  onRequest,
  downloadLink,
  onAccessLost,
}: Readonly<{
  read: Read<BrandAssetsResponse>;
  onRetry: () => void;
  onRequest: (assetId: string) => void;
  downloadLink: BrandApi["downloadLink"];
  onAccessLost: (failure: FailureKey) => void;
}>) {
  const t = useTranslations("Brand");
  if (read.status === "loading") {
    return (
      <div className="grid gap-3">
        {/* the heading is here while loading too, so focus moved by Try again has somewhere to land */}
        <h2 id={HEADING.library} tabIndex={-1} className="text-[15px] font-semibold">
          {t("tab_library")}
        </h2>
        <Placeholder label={t("loadingAssets")} tall />
      </div>
    );
  }
  if (read.status === "failed")
    return (
      <ReadFailed failure={read.failure} headingId={HEADING.library} title={t("assetsFailedTitle")} onRetry={onRetry} />
    );
  return (
    <AssetLibrary list={read.data} onRequest={onRequest} downloadLink={downloadLink} onAccessLost={onAccessLost} />
  );
}

function RequestsPanel({
  read,
  onRetry,
  onOpen,
  onBrowse,
}: Readonly<{
  read: Read<BrandRequestListResponse>;
  onRetry: () => void;
  onOpen: (id: string) => void;
  onBrowse: (() => void) | null;
}>) {
  const t = useTranslations("Brand");
  if (read.status === "loading") {
    return (
      <div className="grid gap-3">
        {/* the heading is here while loading too, so focus moved after a send has somewhere to land */}
        <h2 id={HEADING.requests} tabIndex={-1} className="text-[15px] font-semibold">
          {t("tab_requests")}
        </h2>
        <Placeholder label={t("loadingRequests")} />
      </div>
    );
  }
  if (read.status === "failed")
    return (
      <ReadFailed
        failure={read.failure}
        headingId={HEADING.requests}
        title={t("requestsFailedTitle")}
        onRetry={onRetry}
      />
    );
  return <RequestList list={read.data} onOpen={onOpen} onBrowse={onBrowse} />;
}

/** A read that showed nothing: why, and Try again. A lost session or access reads as no access, not an outage. */
function ReadFailed({
  failure,
  headingId,
  title,
  onRetry,
}: Readonly<{ failure: FailureKey; headingId: string; title: string; onRetry: () => void }>) {
  const t = useTranslations("Brand");
  const tCommon = useTranslations("Common");
  const kind = failure === "failSession" || failure === "failDenied" ? "noAccess" : "loadFailed";
  const again = () => {
    onRetry();
    // after the loading state has replaced this panel, onto its heading; useFocusRecovery then carries focus to the loaded heading
    requestAnimationFrame(() => document.getElementById(headingId)?.focus());
  };
  return (
    <StatePanel
      kind={kind}
      live
      headingId={headingId}
      focusableHeading
      title={title}
      description={t(failure)}
      actions={<RetryButton label={tCommon("retry")} onRetry={again} />}
    />
  );
}

type Figure = Readonly<{ id: string; label: string; meta: string; value: number | null }>;

/** The figures above the tabs, counted from what the API returned; a figure whose read failed shows no number. */
function Figures({
  assets,
  requests,
}: Readonly<{ assets: Read<BrandAssetsResponse>; requests: Read<BrandRequestListResponse> }>) {
  const t = useTranslations("Brand");
  const locale = useLocale();
  const format = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(n));
  const counts = requests.status === "ready" ? requestCounts(requests.data.items) : null;
  const figures: readonly Figure[] = [
    {
      id: "assets",
      label: t("figure_assets"),
      meta: t("figure_assetsMeta"),
      value: assets.status === "ready" ? assets.data.items.length : null,
    },
    { id: "open", label: t("figure_open"), meta: t("figure_openMeta"), value: counts?.open ?? null },
    { id: "approved", label: t("figure_approved"), meta: t("figure_approvedMeta"), value: counts?.approved ?? null },
    { id: "stopUse", label: t("figure_stopUse"), meta: t("figure_stopUseMeta"), value: counts?.stopUse ?? null },
  ];
  const loading = assets.status === "loading" || requests.status === "loading";
  return (
    <section
      aria-label={t("figuresLabel")}
      aria-busy={loading}
      className="grid grid-cols-2 gap-4 max-sm:gap-2.5 xl:grid-cols-4"
    >
      {figures.map((f, i) => (
        <motion.div
          key={f.id}
          className={`${i === 0 ? "cb-tile cb-sky" : "cb-pane"} grid min-w-0 content-start gap-1.5 rounded-[22px] px-5 py-4.5 max-sm:p-4`}
          initial={{ opacity: 0, y: 26, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.9, ease: EXPO, delay: 0.1 + i * 0.07 }}
        >
          <p className="cb-muted text-[12.5px] font-semibold">{f.label}</p>
          <FigureValue value={f.value} loading={loading} format={format} />
          <p className="cb-faint truncate text-[12.5px]">{f.meta}</p>
        </motion.div>
      ))}
    </section>
  );
}

function FigureValue({
  value,
  loading,
  format,
}: Readonly<{ value: number | null; loading: boolean; format: (n: number) => string }>) {
  const t = useTranslations("Brand");
  const type = "text-[26px] font-semibold leading-[1.1] tracking-tight max-sm:text-[22px]";
  if (value !== null)
    return (
      <p className={type}>
        <Count value={value} format={format} duration={1.1} delay={0.3} />
      </p>
    );
  if (loading) return <p aria-hidden="true" className="cb-well h-7 w-12 animate-pulse rounded-lg" />;
  // no false zero: a failed read shows a dash, and says so to assistive technology
  return (
    <p className={type}>
      <span aria-hidden="true">–</span>
      <span className="sr-only">{t("figureUnavailable")}</span>
    </p>
  );
}

/** Before B-9: how a brand request works, and that the kit isn't connected yet. No asset, request or figure. */
function NotConnected() {
  const t = useTranslations("Brand");
  return (
    <Land i={1} className="mx-auto grid w-full max-w-4xl gap-6 py-6" aria-labelledby={HEADING.page}>
      <StatePanel kind="empty" headingId={HEADING.page} title={t("notConnectedTitle")} description={t("whatItHolds")} />
      <RequestFlow />
      <p className="text-center text-[13.5px] leading-relaxed">{t("notConnectedBody")}</p>
    </Land>
  );
}
