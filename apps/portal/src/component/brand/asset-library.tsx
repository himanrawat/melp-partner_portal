"use client";

import { useState } from "react";
import {
  BookOpen,
  CircleAlert,
  Download,
  Handshake,
  Image as ImageIcon,
  LayoutTemplate,
  Shapes,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { BrandAsset, BrandAssetKind, BrandAssetsResponse, NoAssetsReason } from "@melp/contracts/draft";
import { useDateFormat } from "../format/use-date-format";
import { StatePanel } from "../state/state-panel";
import type { StateKind } from "../state/state-kind";
import type { BrandApi } from "./brand-api";
import { accessLost, failureKey, type FailureKey } from "./brand-model";
import { Freshness, HEADING } from "./brand-parts";

const KIND_ICON: Readonly<Record<BrandAssetKind, LucideIcon>> = {
  logo: Shapes,
  partnership_lockup: Handshake,
  guidelines: BookOpen,
  template: LayoutTemplate,
  image: ImageIcon,
};

type LibraryProps = Readonly<{
  list: BrandAssetsResponse;
  onRequest: (assetId: string) => void;
  /** Makes a fresh signed link when the member downloads. */
  downloadLink: BrandApi["downloadLink"];
  onAccessLost: (failure: FailureKey) => void;
}>;
type CardActions = Omit<LibraryProps, "list">;

/** The approved assets, each with its download and a way to ask to use it. */
export function AssetLibrary({ list, ...actions }: LibraryProps) {
  const t = useTranslations("Brand");
  if (list.noAssets !== null) return <NoAssets reason={list.noAssets} />;
  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        {/* tabIndex -1: focus moves here when the tab opens by script; it is not a tab stop */}
        <h2 id={HEADING.library} tabIndex={-1} className="text-[15px] font-semibold">
          {t("libraryTitle", { count: list.items.length })}
        </h2>
        <Freshness at={list.refreshedAt} />
      </header>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {list.items.map((asset) => (
          <AssetCard key={asset.id} asset={asset} {...actions} />
        ))}
      </ul>
    </div>
  );
}

function AssetCard({ asset, onRequest, downloadLink, onAccessLost }: Readonly<{ asset: BrandAsset } & CardActions>) {
  const t = useTranslations("Brand");
  const fmt = useDateFormat();
  const Icon = KIND_ICON[asset.kind];
  return (
    <li className="cb-well grid content-start gap-3 rounded-[22px] p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-(--cb-surface) shadow-[inset_0_0_0_1px_var(--cb-line)]">
          <Icon size={19} strokeWidth={1.6} aria-hidden="true" />
        </span>
        <div className="grid min-w-0 gap-0.5">
          <h3 className="text-[14px] leading-snug font-semibold" dir="auto">
            {asset.name}
          </h3>
          <p className="cb-faint text-[12px]">{t(`kind_${asset.kind}`)}</p>
        </div>
      </div>
      <p className="cb-muted text-[12.5px] leading-relaxed" dir="auto">
        {asset.summary}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="sr-only">{t("formats")}</span>
        {asset.formats.map((format) => (
          <span
            key={format}
            className="rounded-full bg-(--cb-surface) px-2 py-0.5 text-[11px] font-semibold shadow-[inset_0_0_0_1px_var(--cb-line)]"
          >
            {format}
          </span>
        ))}
        <span className="cb-faint ms-auto text-[12px]">{t("updatedOn", { date: fmt.day(asset.updatedAt) })}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-(--cb-line) pt-3">
        <DownloadControl asset={asset} downloadLink={downloadLink} onAccessLost={onAccessLost} />
        {asset.canRequest && (
          <button type="button" className="m-btn m-btn-ink" onClick={() => onRequest(asset.id)}>
            {t("requestUse")}
            <span className="sr-only">: {asset.name}</span>
          </button>
        )}
      </div>
    </li>
  );
}

/**
 * The download, or why there is none. The asset stays listed either way.
 * The signed link is made on click, so a page left open never offers an
 * expired one; a link that can't be made says so, with Try again.
 */
function DownloadControl({
  asset,
  downloadLink,
  onAccessLost,
}: Readonly<{
  asset: BrandAsset;
  downloadLink: BrandApi["downloadLink"];
  onAccessLost: (failure: FailureKey) => void;
}>) {
  const t = useTranslations("Brand");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<FailureKey | null>(null);
  if (asset.download.state === "partnership_only")
    return <p className="cb-muted text-[12.5px] leading-snug">{t("partnershipOnly")}</p>;
  if (asset.download.state === "failed") return <p className="text-[12.5px] leading-snug">{t("downloadFailed")}</p>;

  const download = async () => {
    if (busy) return;
    // the tab opens inside the click, so a popup blocker allows it; it gets the file once the link is made
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    setBusy(true);
    setFailure(null);
    const result = await downloadLink(asset.id);
    setBusy(false);
    if (result.kind === "ok") {
      if (tab) tab.location.href = result.data.url;
      else window.location.assign(result.data.url);
      return;
    }
    tab?.close();
    const key = failureKey(result);
    if (accessLost(key)) onAccessLost(key);
    else setFailure(key);
  };
  return (
    <>
      <button
        type="button"
        className="m-btn aria-disabled:cursor-progress aria-disabled:opacity-60"
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
        onClick={() => void download()}
      >
        <Download size={14} aria-hidden="true" />
        {busy ? t("downloadPreparing") : t("download")}
        <span className="sr-only">
          : {asset.name}, {t("opensInNewTab")}
        </span>
      </button>
      {failure && (
        <p role="alert" className="m-alert basis-full text-[12.5px]" data-tone="error">
          <CircleAlert size={16} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
          <span>
            {t("downloadLinkFailed", { name: asset.name })} {t(failure)}
          </span>
        </p>
      )}
    </>
  );
}

const NO_ASSETS_KIND: Readonly<Record<NoAssetsReason, StateKind>> = {
  finish_onboarding: "locked",
  await_approval: "pending",
  none_published: "empty",
};

/** No asset to show: the API's reason, then how a request will work once there are assets. */
function NoAssets({ reason }: Readonly<{ reason: NoAssetsReason }>) {
  const t = useTranslations("Brand");
  return (
    <div className="grid gap-6">
      <StatePanel
        kind={NO_ASSETS_KIND[reason]}
        headingId={HEADING.library}
        focusableHeading
        title={t("noAssetsTitle")}
        description={t(`noAssets_${reason}`)}
      />
      <RequestFlow />
    </div>
  );
}

/** The four steps every brand request goes through, in words. */
export function RequestFlow() {
  const t = useTranslations("Brand");
  const steps = ["flowChoose", "flowDescribe", "flowDecide", "flowStop"] as const;
  return (
    <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-label={t("flowLabel")}>
      {steps.map((key, i) => (
        <li key={key} className="grid content-start gap-1 rounded-2xl p-3.5 shadow-[inset_0_0_0_1px_var(--cb-line)]">
          <span className="cb-faint text-[12px] font-semibold">{t("flowStep", { n: i + 1 })}</span>
          <span className="text-[13px] font-semibold">{t(`${key}Title`)}</span>
          <span className="cb-muted text-[12.5px] leading-relaxed">{t(`${key}Body`)}</span>
        </li>
      ))}
    </ol>
  );
}
