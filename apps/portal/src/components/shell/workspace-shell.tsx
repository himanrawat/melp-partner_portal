import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect as redirectTo } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import type { MemberOrganization } from "@melp/contracts";
import { redirect } from "../../i18n/navigation";
import { requireAccount, type Account } from "../../lib/account";
import { THEME_COOKIE, themeFrom } from "../../lib/appearance";
import { teamPreviewEnabled } from "../../lib/feature-flags";
import { workspaceUrl } from "../../lib/workspace-host";
import { requestWorkspace } from "../../lib/workspace-request";
import { HREF, navFor, type PageId } from "./nav";
import { PageHead } from "../corbel/shell/page-head";
import { ShellSync, type FrameData } from "./shell-frame";
import { WorkspaceUnavailable } from "./workspace-unavailable";
import { Land } from "../corbel/components/land";
import { accessGate } from "../../component/access/access-gate";
import { GateScreen } from "../../component/access/gate-screen";
import { StatePanel } from "../../component/state/state-panel";

export type WorkspaceContext = { account: Account; active: MemberOrganization };

/** Pages every role reaches, beyond the role's own navigation. */
const ALWAYS = new Set<PageId>(["home", "support", "settings"]);

/**
 * Every workspace page renders through this, so the account is resolved on
 * each navigation (layouts are not re-rendered; see docs/CODE_STRUCTURE.md)
 * and handed to the persistent frame of the (shell) layout (ShellSync).
 *  - signed out / session ended → sign-in; API down → outage screen
 *  - temporary password → change-password; partner application not sent →
 *    the onboarding modal; request with Melp or declined → the waiting or
 *    closed screen; never the page (ADR 0010, ADR 0011; the API refuses
 *    partner data to these accounts as well)
 *  - no memberships → "No workspace yet"
 *  - memberships but none active → account picker (also on another
 *    organization's subdomain, where the API finds no membership)
 *  - organization subdomains on and the page off its organization's host →
 *    the same page there (ADR 0012)
 *  - a page outside the role → a clear denial (the API enforces access anyway)
 */
export async function WorkspaceShell({
  current,
  children,
}: Readonly<{ current: PageId; children: (ctx: WorkspaceContext) => ReactNode }>) {
  const account = await requireAccount();
  if (!account) return bare(<WorkspaceUnavailable />);
  const { me } = account;
  const gate = accessGate(me.user);
  if (gate !== "ready")
    return bare(
      <GateScreen gate={gate} person={me.user} joinOrganization={me.joinRequest?.organizationName ?? null} />,
    );
  const frame = await frameOf(account);

  if (account.organizations.length === 0) {
    const t = await getTranslations("NoWorkspace");
    return (
      <>
        <ShellSync frame={frame} />
        <Land immediate className="cb-pane mx-auto mt-[6vh] grid max-w-xl gap-3 p-8 text-center">
          <h1 className="text-[28px] font-bold tracking-[-0.03em]">{t("title")}</h1>
          <p className="m-muted text-[15px]">{t("body")}</p>
          <p className="m-faint text-[13px]">{t("signedInAs", { email: me.user.email })}</p>
        </Land>
      </>
    );
  }

  const active = me.activeOrganization;
  if (!active) return redirect({ href: "/select-account", locale: await getLocale() });
  const workspace = await requestWorkspace();
  if (workspace && workspace.slug !== active.slug)
    return redirectTo(workspaceUrl(workspace, active.slug, `/${await getLocale()}${HREF[current]}`));

  const allowed = ALWAYS.has(current) || (frame?.pages.includes(current) ?? false);
  const tDenied = await getTranslations("Denied");
  const tRoles = await getTranslations("Roles");
  const tNav = await getTranslations("Nav");
  return (
    <>
      <ShellSync frame={frame} />
      {allowed ? (
        children({ account, active })
      ) : (
        <>
          <PageHead title={tNav(current)} />
          <Land immediate className="cb-pane max-w-2xl p-6 max-sm:p-5">
            <StatePanel
              kind="noAccess"
              title={tDenied("title")}
              description={tDenied("body", { org: active.name, role: tRoles(active.role) })}
            />
          </Land>
        </>
      )}
    </>
  );
}

/** A page shown without the frame (outage, sign-in gates): the frame hides its chrome. */
function bare(content: ReactNode) {
  return (
    <>
      <ShellSync frame={null} />
      {content}
    </>
  );
}

/**
 * What the frame shows for this account, or null where WorkspaceShell shows
 * no frame or redirects. Request-cached reads, so the (shell) layout and the
 * page share one pair of API calls.
 */
async function frameOf(account: Account): Promise<FrameData> {
  const { me, organizations } = account;
  if (accessGate(me.user) !== "ready") return null;
  const user = { name: me.user.name, email: me.user.email };
  const theme = themeFrom((await cookies()).get(THEME_COOKIE)?.value);
  if (organizations.length === 0) return { user, active: null, organizations: [], pages: [], theme, workspace: null };
  const active = me.activeOrganization;
  if (!active) return null;
  const workspace = await requestWorkspace();
  if (workspace && workspace.slug !== active.slug) return null;
  const pages = navFor(active.role, { teamPreviewEnabled: teamPreviewEnabled(process.env.TEAM_PREVIEW_ENABLED) });
  return { user, active, organizations, pages, theme, workspace };
}

/** The frame for the (shell) layout's first render; pages keep it current through ShellSync. */
export async function shellFrame(): Promise<FrameData> {
  const account = await requireAccount();
  return account ? frameOf(account) : null;
}
