import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OnboardingView, type OnboardingViewProps } from "../../../../../component/onboarding/onboarding-view";
import { PageTitle } from "../../../../../components/shell/page-title";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Onboarding"))("title") };
}

/** Apply and onboard (docs/PHASES.md, UI-2): application, approval, agreement, tax and bank, training. */
export default async function OnboardingPage() {
  const t = await getTranslations("Onboarding");
  /*
   * Development only: a floating switch to every onboarding state with
   * fictional sample records. The import sits behind the NODE_ENV check so
   * production builds leave the preview and its fixtures out entirely.
   */
  const DevPreview = process.env.NODE_ENV === "production" ? null : (await import("../../../../../component/onboarding/onboarding-dev-preview")).OnboardingDevPreview;
  return (
    <WorkspaceShell current="onboarding">
      {({ account, active }) => {
        const props = {
          role: active.role,
          email: account.me.user.email,
          // No onboarding source until backend phase B-2: the application can be prepared, later gates say "not connected".
          state: { status: "ready", data: null },
        } satisfies OnboardingViewProps;
        return (
          <>
            <PageTitle title={t("title")} />
            <p className="m-muted -mt-3 mb-5 max-w-2xl text-[14px] sm:text-[15px]">{t("intro", { org: active.name })}</p>
            {DevPreview ? <DevPreview {...props} /> : <OnboardingView {...props} />}
          </>
        );
      }}
    </WorkspaceShell>
  );
}
