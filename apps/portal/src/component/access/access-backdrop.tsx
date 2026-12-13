import { cookies } from "next/headers";
import { HomeOverview } from "../../components/home/home-overview";
import { navFor, type PartnerRole } from "../../components/shell/nav";
import { ShellFrame } from "../../components/shell/shell-frame";
import { THEME_COOKIE, themeFrom } from "../../lib/appearance";
import { homeSectionsOf } from "../home/home-sections";

/** The role a partner request is created with (ADR 0010), so the backdrop shows the full Home layout. */
const PREVIEW_ROLE: PartnerRole = "partner_admin";

/**
 * The blurred workspace behind the access screens: the real shell (top bar
 * and dock) and the real Home dashboard, with every source empty. No account
 * data is loaded or passed in, so a person who removes the blur in the
 * browser finds only empty widgets. Hidden from assistive technology and inert.
 * Fixed to the viewport, so the screen in front of it scrolls on its own.
 */
export async function AccessBackdrop({ name, email }: Readonly<{ name: string; email: string }>) {
  const theme = themeFrom((await cookies()).get(THEME_COOKIE)?.value);
  const pages = navFor(PREVIEW_ROLE, { teamPreviewEnabled: false });
  return (
    <div
      aria-hidden="true"
      inert
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden opacity-80 blur-[6px] select-none"
    >
      <ShellFrame
        initial={{
          user: { name, email },
          active: null,
          organizations: [],
          pages,
          current: "home",
          theme,
          workspace: null,
        }}
      >
        <HomeOverview
          name={name}
          org=""
          role={PREVIEW_ROLE}
          approval="approved"
          sections={homeSectionsOf(pages)}
          pages={pages}
          actions={{ status: "ready", data: null }}
          onboarding={null}
          summary={null}
          welcomed
          team={{ state: { status: "ready", data: null }, me: { userId: "", name, email, role: PREVIEW_ROLE } }}
        />
      </ShellFrame>
    </div>
  );
}
