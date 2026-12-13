"use client";

import { Award, Download } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Certificate, Certification, CertificationsResponse } from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { useDateFormat } from "../format/use-date-format";
import type { FailureKey } from "./enablement-model";
import { RetryButton } from "../state/retry-button";
import { StatePanel } from "../state/state-panel";
import { Freshness, HEADING, Placeholder, ProgressLine, StaleNotice } from "./enablement-parts";

export type CertificationsRead =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; data: CertificationsResponse; stale?: FailureKey }>
  | Readonly<{ status: "failed"; failure: FailureKey }>;

/**
 * The member's certifications, read apart from the courses: a failed read
 * here leaves every course and its completion on screen.
 */
export function CertificationsSection({
  read,
  onRetry,
  onRetryStale,
}: Readonly<{ read: CertificationsRead; onRetry: () => void; onRetryStale: () => void }>) {
  const t = useTranslations("Enablement");
  const tCommon = useTranslations("Common");
  return (
    <Land
      i={2}
      className="cb-pane grid gap-3 p-5 max-sm:p-4"
      aria-labelledby={HEADING.certifications}
      aria-busy={read.status === "loading"}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        {/* tabIndex -1: focus moves here after Try again; it is not a tab stop */}
        <h2 id={HEADING.certifications} tabIndex={-1} className="text-[15px] font-semibold">
          {t("certificationsTitle")}
        </h2>
        {read.status === "ready" && <Freshness at={read.data.refreshedAt} />}
      </header>
      {read.status === "loading" && <Placeholder label={t("loadingCertifications")} rows={2} />}
      {read.status === "failed" && (
        <StatePanel
          kind="loadFailed"
          size="compact"
          headingLevel={3}
          live
          title={t("certificationsFailedTitle")}
          description={`${t(read.failure)} ${t("progressKept")}`}
          actions={<RetryButton label={tCommon("retry")} onRetry={onRetry} />}
        />
      )}
      {read.status === "ready" && read.stale !== undefined && (
        <StaleNotice failure={read.stale} onRetry={onRetryStale} />
      )}
      {read.status === "ready" && read.data.items.length === 0 && (
        <StatePanel
          kind="empty"
          size="compact"
          headingLevel={3}
          title={t("noCertificationsTitle")}
          description={t("noCertificationsBody")}
        />
      )}
      {read.status === "ready" && read.data.items.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {read.data.items.map((c) => (
            <CertificationCard key={c.id} certification={c} />
          ))}
        </ul>
      )}
    </Land>
  );
}

function CertificationCard({ certification }: Readonly<{ certification: Certification }>) {
  const t = useTranslations("Enablement");
  const fmt = useDateFormat();
  const c = certification;
  return (
    <li className="cb-well grid content-start gap-2.5 rounded-2xl p-4">
      <div className="flex items-start gap-2.5">
        <Award size={18} strokeWidth={1.6} aria-hidden="true" className="mt-0.5 flex-none" />
        <div className="grid min-w-0 gap-0.5">
          <h3 className="text-[14px] leading-snug font-semibold" dir="auto">
            {c.name}
          </h3>
          <p className="cb-muted text-[12.5px]">{t(`cert_${c.status}`)}</p>
        </div>
      </div>
      <ProgressLine
        done={c.coursesDone}
        total={c.coursesTotal}
        label={t("coursesProgress", { done: c.coursesDone, total: c.coursesTotal })}
      />
      <ul className="cb-faint grid gap-0.5 text-[12px]">
        {c.earnedOn !== null && <li>{t("earnedOn", { date: fmt.calendarDay(c.earnedOn) })}</li>}
        {c.expiresOn !== null && (
          <li>{t(c.status === "expired" ? "expiredOn" : "expiresOn", { date: fmt.calendarDay(c.expiresOn) })}</li>
        )}
      </ul>
      {c.certificate !== null && <CertificateLink certificate={c.certificate} name={c.name} />}
    </li>
  );
}

/** The certificate document: a download, or why there is none yet. The certification stands either way. */
function CertificateLink({ certificate, name }: Readonly<{ certificate: Certificate; name: string }>) {
  const t = useTranslations("Enablement");
  switch (certificate.state) {
    case "ready":
      return (
        <a href={certificate.url} target="_blank" rel="noopener noreferrer" className="m-btn w-fit">
          <Download size={14} aria-hidden="true" />
          {t("downloadCertificate")}
          <span className="sr-only">
            : {name}, {t("opensInNewTab")}
          </span>
        </a>
      );
    case "pending":
      return <p className="cb-muted text-[12.5px]">{t("certificatePending")}</p>;
    case "failed":
      return <p className="text-[12.5px]">{t("certificateFailed")}</p>;
  }
}
