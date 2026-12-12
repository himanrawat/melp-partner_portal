import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import type { MemberOrganization } from "@melp/contracts";
import { redirect } from "../../i18n/navigation";
import { requireAccount, type Account } from "../../lib/account";
import { THEME_COOKIE, themeFrom } from "../../lib/appearance";
import { teamPreviewEnabled } from "../../lib/feature-flags";
import { navFor, type PageId } from "./nav";
import { PageTitle } from "./page-title";
import { ShellFrame } from "./shell-frame";
import { WorkspaceUnavailable } from "./workspace-unavailable";
import { Land } from "../corbel/components/land";

export type WorkspaceContext = { account: Account; active: MemberOrganization };

/** Pages every role reaches, beyond the role's own navigation. */
const ALWAYS = new Set<PageId>(["home", "support", "settings"]);

/**
 * Every workspace page renders through this, so the account is resolved on
 * each navigation (layouts are not re-rendered; see docs/CODE_STRUCTURE.md).
 *  - signed out / session ended → sign-in; API down → outage screen
 *  - no memberships → "No workspace yet"
 *  - memberships but none active → account picker
 *  - a page outside the role → a clear denial (the API enforces access anyway)
 */
export async function WorkspaceShell({ current, children }: Readonly<{ current: PageId; children: (ctx: WorkspaceContext) => ReactNode }>) {
  const account = await requireAccount();
  if (!account) return <WorkspaceUnavailable />;
  const { me, organizations } = account;
  const user = { name: me.user.name, email: me.user.email };
  const theme = themeFrom((await cookies()).get(THEME_COOKIE)?.value);

  if (organizations.length === 0) {
    const t = await getTranslations("NoWorkspace");
    return (
      <ShellFrame user={user} active={null} organizations={[]} pages={[]} current={null} theme={theme}>
        <Land immediate className="cb-pane mx-auto mt-[6vh] grid max-w-xl gap-3 p-8 text-center">
          <h1 className="text-[28px] font-bold tracking-[-0.03em]">{t("title")}</h1>
          <p className="m-muted text-[15px]">{t("body")}</p>
          <p className="m-faint text-[13px]">{t("signedInAs", { email: user.email })}</p>
        </Land>
      </ShellFrame>
    );
  }

  const active = me.activeOrganization;
  if (!active) return redirect({ href: "/select-account", locale: await getLocale() });

  const pages = navFor(active.role, { teamPreviewEnabled: teamPreviewEnabled(process.env.TEAM_PREVIEW_ENABLED) });
  const allowed = ALWAYS.has(current) || pages.includes(current);
  const tDenied = await getTranslations("Denied");
  const tRoles = await getTranslations("Roles");
  return (
    <ShellFrame user={user} active={active} organizations={organizations} pages={pages} current={current} theme={theme}>
      {allowed ? (
        children({ account, active })
      ) : (
        <>
          <PageTitle title={tDenied("title")} />
          <Land immediate className="cb-pane grid max-w-2xl gap-2 p-7">
            <p className="text-[15px]">{tDenied("body", { org: active.name, role: tRoles(active.role) })}</p>
          </Land>
        </>
      )}
    </ShellFrame>
  );
}
