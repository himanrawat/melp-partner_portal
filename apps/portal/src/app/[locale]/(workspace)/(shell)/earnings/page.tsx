import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EarningsView, type EarningsViewProps } from "../../../../../component/earnings/earnings-view";
import { PayoutDetailsCard } from "../../../../../component/earnings/payout-details-card";
import { loadOnboarding } from "../../../../../component/onboarding/onboarding-source";
import { hasOnboarding } from "../../../../../components/shell/nav";
import { PageTitle } from "../../../../../components/shell/page-title";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Nav"))("earnings") };
}

/**
 * Earnings (docs/PHASES.md, UI-7): payout details for admins and finance
 * (ADR 0013), then totals, ledger rows with the next eligibility reason,
 * payout status and My terms.
 */
export default async function EarningsPage() {
  const t = await getTranslations("Earnings");
  const tNav = await getTranslations("Nav");
  /*
   * Development only: a floating switch to fictional earnings and read
   * failures. The import sits behind the NODE_ENV check so production builds
   * leave the preview and its fixtures out entirely.
   */
  const DevPreview = process.env.NODE_ENV === "production" ? null : (await import("../../../../../component/earnings/earnings-dev-preview")).EarningsDevPreview;
  const onboarding = await loadOnboarding();
  // The API sends payout details only to roles that manage them (null otherwise).
  const record = onboarding.status === "ready" ? onboarding.data : null;
  return (
    <WorkspaceShell current="earnings">
      {({ active }) => {
        // No earnings source until backend phase B-7: the page explains how earnings move and shows no amount.
        const props = { api: null } satisfies EarningsViewProps;
        return (
          <>
            <PageTitle title={tNav("earnings")} />
            <p className="m-muted -mt-3 mb-5 max-w-2xl text-[14px] sm:text-[15px]">{t("intro", { org: active.name })}</p>
            {hasOnboarding(active.role) && record?.payout && (
              <PayoutDetailsCard
                key={`payout-${active.id}`}
                initial={record.payout}
                holder={record.agreement.status === "accepted" ? record.agreement.legalName : ""}
              />
            )}
            {/* keyed by account: switching accounts (router.refresh keeps client state) reads afresh */}
            {DevPreview ? <DevPreview key={active.id} {...props} /> : <EarningsView key={active.id} {...props} />}
          </>
        );
      }}
    </WorkspaceShell>
  );
}
