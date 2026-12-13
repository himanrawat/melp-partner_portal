import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EarningsView, type EarningsViewProps } from "../../../../../component/earnings/earnings-view";
import { loadOnboarding } from "../../../../../component/onboarding/onboarding-source";
import { payoutReminder } from "../../../../../component/onboarding/stages";
import { hasOnboarding } from "../../../../../components/shell/nav";
import { PageHead } from "../../../../../components/corbel/shell/page-head";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Nav"))("earnings") };
}

/**
 * Earnings (docs/PHASES.md, UI-7): totals, ledger rows with the next
 * eligibility reason, payout status and My terms. Payout details (ADR 0013)
 * are on Settings → Profile.
 */
export default async function EarningsPage() {
  const t = await getTranslations("Earnings");
  const tNav = await getTranslations("Nav");
  /*
   * Development only: a floating switch to fictional earnings and read
   * failures. The import sits behind the NODE_ENV check so production builds
   * leave the preview and its fixtures out entirely.
   */
  const DevPreview =
    process.env.NODE_ENV === "production"
      ? null
      : (await import("../../../../../component/earnings/earnings-dev-preview")).EarningsDevPreview;
  // The API sends payout details only to roles that manage them (null otherwise).
  const onboarding = await loadOnboarding();
  const record = onboarding.status === "ready" ? onboarding.data : null;
  // Incomplete: never sent (asks to add, like "Add later"), put off or rejected.
  const reminder = record?.payout?.status === "not_started" ? "deferred" : payoutReminder(record);
  return (
    <WorkspaceShell current="earnings">
      {({ active }) => {
        // No earnings source until backend phase B-7: the page explains how earnings move and shows no amount.
        const props = {
          api: null,
          payoutReminder: hasOnboarding(active.role) ? reminder : null,
        } satisfies EarningsViewProps;
        return (
          <>
            <PageHead title={tNav("earnings")} />
            <p className="m-muted -mt-3 mb-5 max-w-2xl text-[14px] sm:text-[15px]">
              {t("intro", { org: active.name })}
            </p>
            {/* keyed by account: switching accounts (router.refresh keeps client state) reads afresh */}
            {DevPreview ? <DevPreview key={active.id} {...props} /> : <EarningsView key={active.id} {...props} />}
          </>
        );
      }}
    </WorkspaceShell>
  );
}
