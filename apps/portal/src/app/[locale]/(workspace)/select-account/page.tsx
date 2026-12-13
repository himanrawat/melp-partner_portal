import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "../../../../i18n/navigation";
import { requireAccount } from "../../../../lib/account";
import { requestWorkspace } from "../../../../lib/workspace-request";
import { WorkspaceUnavailable } from "../../../../components/shell/workspace-unavailable";
import { Land } from "../../../../components/corbel/components/land";
import { AccountList } from "./_components/account-list";
import { accessGate } from "../../../../component/access/access-gate";
import { GateScreen } from "../../../../component/access/gate-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("SelectAccount"))("title") };
}

/**
 * The account picker. Outside the (shell) pages, so "no active account" never
 * redirects it to itself; it resolves the account itself (same session and
 * outage handling as the shell).
 */
export default async function SelectAccountPage() {
  const account = await requireAccount();
  if (!account) return <WorkspaceUnavailable />;
  const { organizations, me } = account;
  const gate = accessGate(me.user);
  if (gate !== "ready")
    return <GateScreen gate={gate} person={me.user} joinOrganization={me.joinRequest?.organizationName ?? null} />;
  if (organizations.length === 0) return redirect({ href: "/home", locale: await getLocale() });
  const t = await getTranslations("SelectAccount");
  return (
    <main className="m grid min-h-dvh place-items-center p-4 sm:p-6">
      <Land immediate className="cb-pane grid w-full max-w-lg gap-4 p-7 sm:p-8" aria-labelledby="select-title">
        {/* eslint-disable-next-line @next/next/no-img-element -- brand SVG, shown as supplied */}
        <img src="/brand/melp-app-mark.svg" alt="" width={40} height={40} className="h-10 w-10" />
        <div className="grid gap-1.5">
          <h1 id="select-title" className="text-[28px] font-bold tracking-[-0.03em]">
            {t("title")}
          </h1>
          <p className="m-muted">{t("intro", { count: organizations.length })}</p>
        </div>
        <AccountList
          organizations={organizations}
          activeId={me.activeOrganization?.id ?? null}
          workspace={await requestWorkspace()}
        />
      </Land>
    </main>
  );
}
