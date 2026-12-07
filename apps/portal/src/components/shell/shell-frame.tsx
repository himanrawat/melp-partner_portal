"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { useTranslations } from "next-intl";
import type { MemberOrganization } from "@melp/contracts";
import { Link } from "../../i18n/navigation";
import { AccountSwitcher } from "./account-switcher";
import { Dock } from "./dock";
import { HREF, type PageId } from "./nav";
import { PillTabs } from "./pill-tabs";
import { ToastProvider } from "./toasts";
import { UserMenu } from "./user-menu";

export type ShellUser = { name: string; email: string };

/**
 * The Corbel frame: dock, top bar (account, page tabs, person) and the page.
 * With no active account (no workspace yet) it shows only the brand and the
 * person menu, so the user can still sign out. The top bar and dock render
 * visible from the server (no entrance fade): navigation must not depend on
 * JavaScript animation running.
 */
export function ShellFrame({
  user,
  active,
  organizations,
  pages,
  current,
  children,
}: {
  user: ShellUser;
  active: MemberOrganization | null;
  organizations: MemberOrganization[];
  pages: PageId[];
  current: PageId | null;
  children: ReactNode;
}) {
  const t = useTranslations("Nav");
  const tCommon = useTranslations("Common");
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <div className="m relative isolate min-h-dvh w-full min-w-0 overflow-x-clip">
          <div className="relative mx-auto flex w-full max-w-[100rem] flex-col">
            <header
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3.5 px-4 pb-3 pt-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-5 lg:pb-5 lg:pe-7 lg:ps-[104px] lg:pt-[22px]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Link href={HREF.home} className="flex-none rounded-[12px]" aria-label={tCommon("goHome")}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- brand SVG, shown as supplied */}
                  <img src="/brand/melp-app-mark.svg" alt="" width={40} height={40} className="h-10 w-10" />
                </Link>
                {active ? <AccountSwitcher active={active} organizations={organizations} /> : <b className="truncate text-[17px] font-bold tracking-[-0.02em]">{tCommon("appName")}</b>}
              </div>
              <div className="hidden min-w-0 justify-self-center lg:block">
                {active && pages.length > 1 && <PillTabs<PageId> label={t("label")} value={current} items={pages.map((id) => ({ id, label: t(id), href: HREF[id] }))} />}
              </div>
              <div className="justify-self-end">
                <UserMenu name={user.name} email={user.email} showSettings={active !== null} />
              </div>
            </header>
            <main id="main" className="min-w-0 flex-1 px-4 pb-[120px] sm:px-6 lg:pb-10 lg:pe-7 lg:ps-[104px]">
              {children}
            </main>
          </div>
          {/* after the page in the DOM: keyboard order is top bar, page, then the dock */}
          {active && <Dock pages={pages} current={current} />}
        </div>
      </ToastProvider>
    </MotionConfig>
  );
}
