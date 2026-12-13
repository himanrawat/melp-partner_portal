import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { loadTeam } from "../../../../../component/team/team-source";
import { TeamView, type TeamViewProps } from "../../../../../component/team/team-view";
import { PageHead } from "../../../../../components/corbel/shell/page-head";
import { WorkspaceShell } from "../../../../../components/shell/workspace-shell";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Nav"))("team") };
}

/** Team (ADR 0012): members and roles, join requests, and members added with a temporary password. */
export default async function TeamPage() {
  const t = await getTranslations("Team");
  const tNav = await getTranslations("Nav");
  /*
   * Development only: a floating switch to a fictional populated team and
   * failure outcomes. The import sits behind the NODE_ENV check so production
   * builds leave the preview and its fixtures out entirely.
   */
  const DevPreview =
    process.env.NODE_ENV === "production"
      ? null
      : (await import("../../../../../component/team/team-dev-preview")).TeamDevPreview;
  const state = await loadTeam();
  return (
    <WorkspaceShell current="team">
      {({ account, active }) => {
        const props = {
          me: {
            userId: account.me.user.id,
            name: account.me.user.name,
            email: account.me.user.email,
            role: active.role,
          },
          // GET /team (team-source.ts); without it (a role that cannot read the team) the list shows you, from the account record.
          state,
        } satisfies TeamViewProps;
        return (
          <>
            <PageHead title={tNav("team")} />
            <p className="m-muted -mt-3 mb-5 max-w-2xl text-[14px] sm:text-[15px]">
              {t("intro", { org: active.name })}
            </p>
            {DevPreview ? <DevPreview {...props} /> : <TeamView {...props} />}
          </>
        );
      }}
    </WorkspaceShell>
  );
}
