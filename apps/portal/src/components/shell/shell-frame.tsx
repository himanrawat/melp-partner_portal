"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type WheelEvent,
} from "react";
import { AnimatePresence, MotionConfig, useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";
import type { MemberOrganization } from "@melp/contracts";
import { Link, usePathname } from "../../i18n/navigation";
import type { Theme } from "../../lib/appearance";
import type { WorkspaceHost } from "../../lib/workspace-host";
import { Dock, type DockItem } from "../corbel/shell/dock";
import { MoreSheet } from "../corbel/shell/more-sheet";
import { TopBar } from "../corbel/shell/top-bar";
import { switchThemeWithWipe } from "../corbel/lib/theme-transition";
import { StatePanel } from "../../component/state/state-panel";
import { applyTheme, useTheme } from "../../component/appearance/theme";
import { AccountSwitcher } from "./account-switcher";
import { PAGE_ICON } from "./icons";
import { HREF, navTabsFor, tabOf, type PageId } from "./nav";
import { ToastProvider } from "./toasts";
import { UserMenu } from "./user-menu";

export type ShellUser = { name: string; email: string };

/** What the frame shows: the person, their account and pages. Null: no frame (sign-in gates, outage, redirects). */
export type FrameData = Readonly<{
  user: ShellUser;
  active: MemberOrganization | null;
  organizations: readonly MemberOrganization[];
  pages: readonly PageId[];
  /** The theme the server rendered (from the device's cookie), for the theme switch's first render. */
  theme: Theme;
  /** The organization subdomain the page is on, when the portal serves them; switching accounts then changes host. */
  workspace: WorkspaceHost | null;
  /** The lit page when the route is not a workspace page (the access screens' backdrop shows Home). */
  current?: PageId;
}> | null;

/** Tools on the desktop dock and in the phone's More sheet, as in Corbel. */
const TOOLS: readonly PageId[] = ["team", "settings", "support"];
/** Tabs on the phone's dock before More (Corbel: Dashboard and Orders). */
const PHONE_TABS = 2;
const MORE_SHEET_ID = "m-more-sheet";

const SetFrame = createContext<((frame: FrameData) => void) | null>(null);

/**
 * Hands the frame the data the page resolved. Every workspace page renders
 * this (workspace-shell.tsx), so the frame never shows a membership the
 * server no longer grants, while the frame itself stays mounted across
 * navigation (it lives in the (shell) layout) and Corbel's pill can travel.
 */
export function ShellSync({ frame }: Readonly<{ frame: FrameData }>) {
  const set = useContext(SetFrame);
  useLayoutEffect(() => set?.(frame), [set, frame]);
  return null;
}

/** The page a pathname belongs to (its first segment), for the lit tab. */
function pageOf(pathname: string): PageId | null {
  const first = `/${pathname.split("/")[1] ?? ""}`;
  const hit = (Object.keys(HREF) as PageId[]).find((id) => HREF[id] === first);
  return hit ?? null;
}

/**
 * The Corbel frame (components/corbel), mounted once by the (shell) layout:
 * TopBar with the account and person, the Dock (tools rail from lg, bottom
 * bar with More below), the mesh, and <main>. From lg the frame is locked to
 * the window and only <main> scrolls, as in Corbel.
 */
export function ShellFrame({ initial, children }: Readonly<{ initial: FrameData; children: ReactNode }>) {
  const [synced, setSynced] = useState<FrameData | undefined>(undefined);
  const frame = synced === undefined ? initial : synced;
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <SetFrame.Provider value={setSynced}>
          {frame ? <Chrome frame={frame}>{children}</Chrome> : children}
        </SetFrame.Provider>
      </ToastProvider>
    </MotionConfig>
  );
}

function Chrome({ frame, children }: Readonly<{ frame: NonNullable<FrameData>; children: ReactNode }>) {
  const { user, active, organizations, pages, workspace } = frame;
  const tCommon = useTranslations("Common");
  const tNav = useTranslations("Nav");
  const reduce = useReducedMotion() ?? false;
  const theme = useTheme(frame.theme);
  const pathname = usePathname();
  const current = frame.current ?? pageOf(pathname);
  const mainRef = useRef<HTMLElement>(null);
  const moreRef = useRef<HTMLButtonElement | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  /* a new page starts at the top of <main> (it scrolls, not the window, from lg); a #fragment keeps its target */
  useEffect(() => {
    if (!globalThis.location.hash) mainRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  const tabs = navTabsFor(pages);
  const currentTab = tabOf(tabs, current)?.id ?? null;
  const tools = active ? TOOLS.filter((id) => id !== "team" || pages.includes("team")) : [];
  const item = (id: PageId, lit = id === current): DockItem => ({
    id,
    label: tNav(id),
    icon: PAGE_ICON[id],
    href: HREF[id],
    current: lit,
  });
  const phoneTabs = tabs.slice(0, PHONE_TABS);
  const sheetTabs = tabs.slice(PHONE_TABS);
  const inSheet = current !== null && !phoneTabs.some((tab) => tab.pages.includes(current));

  /* From lg only <main> scrolls: hand wheels over the dock, top bar or margins to it (Corbel). */
  const forwardWheel = (e: WheelEvent<HTMLDivElement>) => {
    const main = mainRef.current;
    const target = e.target as Element;
    if (!main || main.contains(target) || target.closest('[role="dialog"]')) return;
    if (getComputedStyle(main).overflowY !== "auto") return;
    /* deltaMode: 0 pixels, 1 lines, 2 pages */
    const unit = [1, 16, main.clientHeight][e.deltaMode] ?? 1;
    main.scrollBy({ top: e.deltaY * unit });
  };

  return (
    <div
      onWheel={forwardWheel}
      className="m relative isolate w-full min-w-0 overflow-x-clip lg:h-dvh lg:overflow-hidden"
    >
      <div className="cb-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden lg:absolute" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="relative mx-auto flex w-full max-w-[100rem] flex-col lg:h-full">
        <TopBar<PageId>
          brand={
            <div className="flex min-w-0 items-center gap-2.5">
              <Link href={HREF.home} className="flex-none rounded-xl" aria-label={tCommon("goHome")}>
                {/* eslint-disable-next-line @next/next/no-img-element -- brand SVG, shown as supplied */}
                <img src="/brand/melp-app-mark.svg" alt="" width={40} height={40} className="h-10 w-10" />
              </Link>
              {active ? (
                <AccountSwitcher active={active} organizations={organizations} workspace={workspace} />
              ) : (
                <b className="truncate text-[17px] font-bold tracking-[-0.02em]">{tCommon("appName")}</b>
              )}
            </div>
          }
          tabs={tabs.map(({ id }) => ({ id, label: tNav(id), icon: PAGE_ICON[id], href: HREF[id] }))}
          current={currentTab}
          tabsLabel={tNav("label")}
          moreLabel={tNav("more")}
          moreShowing={(label) => tNav("moreShowing", { page: label })}
          end={<UserMenu name={user.name} email={user.email} showSettings={active !== null} />}
        />
        <main
          id="main"
          ref={mainRef}
          className="cb-scroll min-w-0 flex-1 px-4 pb-30 sm:px-6 lg:overflow-y-auto lg:ps-26 lg:pe-7 lg:pb-10"
        >
          {children}
        </main>
        {/* after the page in the DOM: keyboard order is top bar, page, then the dock (placed by CSS) */}
        {tabs.length > 0 && (
          <Dock
            label={tNav("tools")}
            phoneItems={phoneTabs.map((tab) => item(tab.id, tab.id === currentTab))}
            railItems={tools.map((id) => item(id))}
            more={
              sheetTabs.length > 0 || tools.length > 0
                ? {
                    label: tNav("more"),
                    expanded: moreOpen,
                    on: inSheet,
                    onToggle: () => setMoreOpen((o) => !o),
                    buttonRef: moreRef,
                    controls: MORE_SHEET_ID,
                  }
                : undefined
            }
            notifications={{
              label: tNav("notifications"),
              title: tNav("notifications"),
              empty: (
                <StatePanel
                  kind="empty"
                  size="compact"
                  headingLevel={3}
                  className="px-4 py-5"
                  title={tNav("notificationsEmptyTitle")}
                  description={tNav("notificationsEmptyBody")}
                />
              ),
            }}
            theme={{
              value: theme,
              tip: tNav("theme"),
              toLight: tNav("themeToLight"),
              toDark: tNav("themeToDark"),
              onToggle: (el) => switchThemeWithWipe(theme === "dark" ? "light" : "dark", applyTheme, el, reduce),
            }}
          />
        )}
      </div>
      <AnimatePresence>
        {moreOpen && (
          <MoreSheet
            id={MORE_SHEET_ID}
            title={tNav("more")}
            closeLabel={tNav("moreClose")}
            triggerRef={moreRef}
            onClose={() => setMoreOpen(false)}
            groups={[
              {
                id: "pages",
                label: tNav("label"),
                items: sheetTabs.flatMap((tab) => tab.pages.map((id) => ({ ...item(id), sub: id !== tab.id }))),
              },
              { id: "tools", label: tNav("tools"), items: tools.map((id) => item(id)) },
            ].filter((group) => group.items.length > 0)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
