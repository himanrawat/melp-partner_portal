"use client";

import { useCallback, useEffect, useState } from "react";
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
import { addRequest, listFailureKey, requestCounts, type FailureKey } from "./brand-model";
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

/** Reads once when mounted and again on retry; an answer that arrives after a newer read started is dropped. */
function useRead<T>(read: () => Promise<ApiResult<T>>): [Read<T>, (data: T) => void, () => void] {
  const [state, setState] = useState<Read<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void read().then((result) => {
      if (!live) return;
      setState(result.kind === "ok" ? { status: "ready", data: result.data } : { status: "failed", failure: listFailureKey(result) });
    });
    return () => {
      live = false;
    };
  }, [read, attempt]);
  const replace = useCallback((data: T) => setState({ status: "ready", data }), []);
  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);
  return [state, replace, retry];
}

type Tab = "library" | "requests";

function Connected({ api }: Readonly<{ api: BrandApi }>) {
  const t = useTranslations("Brand");
  const [assets, , retryAssets] = useRead<BrandAssetsResponse>(api.assets);
  const [requests, replaceRequests, retryRequests] = useRead<BrandRequestListResponse>(api.requests);
  const [tab, setTab] = useState<Tab>("library");
  const [openId, setOpenId] = useState<string | null>(null);
  const [target, setTarget] = useState<RequestTarget | null>(null);
  const [sent, setSent] = useState<string | null>(null);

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
    setOpenId(null);
    setTarget({ assetId: request.assetId, revises: request });
  };
  /** The new request goes to the top of the list, the Requests tab opens and its heading takes focus. */
  const onSent = (request: BrandRequest) => {
    if (requests.status === "ready") replaceRequests({ ...requests.data, items: addRequest(requests.data.items, request) });
    setTarget(null);
    setTab("requests");
    setSent(request.reference);
    // after the sheet hands focus back, so the confirmation is read from the list it belongs to
    window.setTimeout(() => document.getElementById(HEADING.requests)?.focus(), 120);
  };

  const assetItems = assets.status === "ready" ? assets.data.items : [];
  const requestItems = requests.status === "ready" ? requests.data.items : [];
  const openRequestRecord = openId === null ? null : (requestItems.find((r) => r.id === openId) ?? null);
  const canBrowse = assetItems.some((a) => a.canRequest);
  const tabs = [
    { id: "library" as const, label: t("tab_library") },
    { id: "requests" as const, label: t("tab_requests") },
  ];
  const counts: Partial<Record<Tab, number>> = {};
  if (assets.status === "ready") counts.library = assetItems.length;
  if (requests.status === "ready") counts.requests = requestItems.length;

  return (
    <div className="flex flex-col gap-4 max-sm:gap-3">
      <Figures assets={assets} requests={requests} />

      <motion.div className="cb-noscroll -m-0.75 overflow-x-auto p-0.75" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.3 }}>
        <div className="min-w-max">
          <Segmented tabs panelId={TAB_PANEL} label={t("tabsLabel")} items={tabs} value={tab} onChange={setTab} counts={counts} />
        </div>
      </motion.div>

      <p role="status" className="text-[13px] font-semibold empty:hidden">{sent === null ? "" : t("sentNow", { ref: sent })}</p>

      <Land i={4} id={TAB_PANEL} role="tabpanel" aria-labelledby={segmentTabId(TAB_PANEL, tab)} className="cb-pane min-w-0 p-5 max-sm:p-4">
        {tab === "library" && <LibraryPanel read={assets} onRetry={retryAssets} onRequest={startRequest} />}
        {tab === "requests" && <RequestsPanel read={requests} onRetry={retryRequests} onOpen={openRequest} onBrowse={canBrowse ? () => setTab("library") : null} />}
      </Land>

      <RequestSheet request={openRequestRecord} onClose={closeSheet} onRevise={revise} />
      <RequestForm target={target} assets={assetItems} onSubmit={api.submit} onSent={onSent} onClose={closeForm} />
    </div>
  );
}

function LibraryPanel({ read, onRetry, onRequest }: Readonly<{ read: Read<BrandAssetsResponse>; onRetry: () => void; onRequest: (assetId: string) => void }>) {
  const t = useTranslations("Brand");
  if (read.status === "loading") return <Placeholder label={t("loadingAssets")} tall />;
  if (read.status === "failed") return <ReadFailed failure={read.failure} headingId={HEADING.library} title={t("assetsFailedTitle")} onRetry={onRetry} />;
  return <AssetLibrary list={read.data} onRequest={onRequest} />;
}

function RequestsPanel({ read, onRetry, onOpen, onBrowse }: Readonly<{ read: Read<BrandRequestListResponse>; onRetry: () => void; onOpen: (id: string) => void; onBrowse: (() => void) | null }>) {
  const t = useTranslations("Brand");
  if (read.status === "loading") {
    return (
      <div className="grid gap-3">
        {/* the heading is here while loading too, so focus moved after a send has somewhere to land */}
        <h2 id={HEADING.requests} tabIndex={-1} className="text-[15px] font-semibold">{t("tab_requests")}</h2>
        <Placeholder label={t("loadingRequests")} />
      </div>
    );
  }
  if (read.status === "failed") return <ReadFailed failure={read.failure} headingId={HEADING.requests} title={t("requestsFailedTitle")} onRetry={onRetry} />;
  return <RequestList list={read.data} onOpen={onOpen} onBrowse={onBrowse} />;
}

/** A read that showed nothing: why, and Try again. A lost session or access reads as no access, not an outage. */
function ReadFailed({ failure, headingId, title, onRetry }: Readonly<{ failure: FailureKey; headingId: string; title: string; onRetry: () => void }>) {
  const t = useTranslations("Brand");
  const tCommon = useTranslations("Common");
  const kind = failure === "failSession" || failure === "failDenied" ? "noAccess" : "loadFailed";
  const again = () => {
    onRetry();
    document.getElementById(headingId)?.focus();
  };
  return (
    <StatePanel kind={kind} layout="split" live headingId={headingId} focusableHeading title={title} description={t(failure)}
      actions={<RetryButton label={tCommon("retry")} onRetry={again} />} />
  );
}

type Figure = Readonly<{ id: string; label: string; meta: string; value: number | null }>;

/** The figures above the tabs, counted from what the API returned; a figure whose read failed shows no number. */
function Figures({ assets, requests }: Readonly<{ assets: Read<BrandAssetsResponse>; requests: Read<BrandRequestListResponse> }>) {
  const t = useTranslations("Brand");
  const locale = useLocale();
  const format = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(n));
  const counts = requests.status === "ready" ? requestCounts(requests.data.items) : null;
  const figures: readonly Figure[] = [
    { id: "assets", label: t("figure_assets"), meta: t("figure_assetsMeta"), value: assets.status === "ready" ? assets.data.items.length : null },
    { id: "open", label: t("figure_open"), meta: t("figure_openMeta"), value: counts?.open ?? null },
    { id: "approved", label: t("figure_approved"), meta: t("figure_approvedMeta"), value: counts?.approved ?? null },
    { id: "stopUse", label: t("figure_stopUse"), meta: t("figure_stopUseMeta"), value: counts?.stopUse ?? null },
  ];
  const loading = assets.status === "loading" || requests.status === "loading";
  return (
    <section aria-label={t("figuresLabel")} aria-busy={loading} className="grid grid-cols-2 gap-4 max-sm:gap-2.5 xl:grid-cols-4">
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

function FigureValue({ value, loading, format }: Readonly<{ value: number | null; loading: boolean; format: (n: number) => string }>) {
  const t = useTranslations("Brand");
  const type = "text-[26px] font-semibold leading-[1.1] tracking-tight max-sm:text-[22px]";
  if (value !== null) return <p className={type}><Count value={value} format={format} duration={1.1} delay={0.3} /></p>;
  if (loading) return <p aria-hidden="true" className="cb-well h-7 w-12 animate-pulse rounded-lg" />;
  // no false zero: a failed read shows a dash, and says so to assistive technology
  return <p className={type}><span aria-hidden="true">–</span><span className="sr-only">{t("figureUnavailable")}</span></p>;
}

/** Before B-9: how a brand request works, and that the kit isn't connected yet. No asset, request or figure. */
function NotConnected() {
  const t = useTranslations("Brand");
  return (
    <Land i={1} className="cb-pane grid max-w-4xl gap-6 p-6 max-sm:p-5" aria-labelledby={HEADING.page}>
      <StatePanel kind="empty" layout="split" headingId={HEADING.page} title={t("notConnectedTitle")} description={t("whatItHolds")} />
      <RequestFlow />
      <p className="text-[13.5px] leading-relaxed">{t("notConnectedBody")}</p>
    </Land>
  );
}
