"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { useTranslations } from "next-intl";
import type { MemberOrganization } from "@melp/contracts";
import { Link } from "../../i18n/navigation";
import type { Theme } from "../../lib/appearance";
import type { WorkspaceHost } from "../../lib/workspace-host";
import { NotificationsButton } from "../../component/shell/notifications-button";
import { ThemeToggle } from "../../component/shell/theme-toggle";
import { AccountSwitcher } from "./account-switcher";
import { Dock } from "./dock";
import { HREF, type PageId } from "./nav";
import { ToastProvider } from "./toasts";
import { UserMenu } from "./user-menu";

export type ShellUser = { name: string; email: string };

/**
 * The Corbel frame: primary navigation dock, top bar (account and person) and the page.
 * With no active account (no workspace yet) it shows only the brand and the
 * person menu, so the user can still sign out. The dock shows whenever
 * there are pages (the access screens' backdrop passes them with no account). The top bar and dock render
 * visible from the server (no entrance fade): navigation must not depend on
 * JavaScript animation running.
 */
export function ShellFrame({
  user,
  active,
  organizations,
  pages,
  current,
  theme,
  workspace = null,
  children,
}: Readonly<{
  user: ShellUser;
  active: MemberOrganization | null;
  organizations: readonly MemberOrganization[];
  pages: readonly PageId[];
  current: PageId | null;
  /** The theme the server rendered (from the device's cookie), for the theme switch's first render. */
  theme: Theme;
  /** The organization subdomain the page is on, when the portal serves them; switching accounts then changes host. */
  workspace?: WorkspaceHost | null;
  children: ReactNode;
}>) {
  const tCommon = useTranslations("Common");
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <div className="m relative isolate min-h-dvh w-full min-w-0 overflow-x-clip">
          <div className="relative mx-auto flex w-full max-w-[100rem] flex-col">
            {/* stays put while the page scrolls beneath it; frosted so content reads as passing under */}
            <header
              className="sticky top-0 z-30 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3.5 bg-[color-mix(in_srgb,var(--m-bg)_84%,transparent)] px-4 pb-3 pt-4 backdrop-blur-md sm:px-6 lg:gap-5 lg:pb-5 lg:pe-7 lg:ps-26 lg:pt-5.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Link href={HREF.home} className="flex-none rounded-xl" aria-label={tCommon("goHome")}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- brand SVG, shown as supplied */}
                  <img src="/brand/melp-app-mark.svg" alt="" width={40} height={40} className="h-10 w-10" />
                </Link>
                {active ? <AccountSwitcher active={active} organizations={organizations} workspace={workspace} /> : <b className="truncate text-[17px] font-bold tracking-[-0.02em]">{tCommon("appName")}</b>}
              </div>
              <div className="flex items-center gap-1 justify-self-end">
                {active && (
                  <>
                    <NotificationsButton />
                    <ThemeToggle initial={theme} />
                  </>
                )}
                <UserMenu name={user.name} email={user.email} showSettings={active !== null} />
              </div>
            </header>
            <main id="main" className="min-w-0 flex-1 px-4 pb-30 sm:px-6 lg:pb-10 lg:pe-7 lg:ps-26">
              {children}
            </main>
          </div>
          {/* after the page in the DOM: keyboard order is top bar, page, then the dock */}
          {pages.length > 0 && <Dock pages={pages} current={current} />}
        </div>
      </ToastProvider>
    </MotionConfig>
  );
}
