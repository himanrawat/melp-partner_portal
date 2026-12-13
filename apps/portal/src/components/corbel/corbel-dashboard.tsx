"use client";

import { useCallback, useMemo, useRef, useState, type WheelEvent } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { Avatar } from "./components/avatar";
import { Logo } from "./components/logo";
import { DashboardView } from "./dashboard/dashboard-view";
import { PAGES, PHONE_MORE, SUBS, TABS, TITLES, isFull, tabOf, type View } from "./data/navigation";
import { NOTICES } from "./data/notices";
import { FLOW, SEED_ORDERS, STATUS_LABEL, isOpen, type Order } from "./data/orders";
import { initialsOf } from "./lib/format";
import { usePropState } from "./lib/hooks";
import { switchThemeWithWipe } from "./lib/theme-transition";
import { LockedView } from "./locked/locked-view";
import { OrderSheet } from "./orders/order-sheet";
import { OrdersView } from "./orders/orders-view";
import { SettingsView } from "./settings/settings-view";
import { Dock } from "./shell/dock";
import { MoreSheet } from "./shell/more-sheet";
import { LiveShoppers, PageHead } from "./shell/page-head";
import { Toasts, useToasts } from "./shell/toasts";
import { TopBar } from "./shell/top-bar";
import { STYLE } from "./styles";
import type { CorbelDashboardProps, CorbelPalette, CorbelTheme, Member } from "./types";

/**
 * The Corbel store dashboard. Holds the app state (view, orders, theme,
 * names) and composes the shell: Dock, TopBar, PageHead, the current view,
 * and the sheets and toasts that float above.
 */
export default function CorbelDashboard({
  storeName: storeProp = "Corbel Supply Co.",
  ownerName: ownerProp = "Mara Reyes",
  palette: paletteProp = "mono",
  theme: themeProp = "light",
  className = "",
}: Readonly<CorbelDashboardProps>) {
  const reduce = useReducedMotion() ?? false;
  const rootRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement | null>(null);
  /* props set the starting look and names; Settings owns them afterwards */
  const [theme, setTheme] = usePropState<CorbelTheme>(themeProp);
  const [palette, setPalette] = usePropState<CorbelPalette>(paletteProp);
  const [ownerName, setOwnerName] = usePropState(ownerProp);
  const [storeName, setStoreName] = usePropState(storeProp);
  const [view, setView] = useState<View>("dashboard");
  const [orders, setOrders] = useState<Order[]>(SEED_ORDERS);
  const [openOrder, setOpenOrder] = useState<string | null>(null);
  const [moreSheet, setMoreSheet] = useState(false);
  const [unread, setUnread] = useState<Set<string>>(() => new Set(["n1", "n2", "n3"]));
  const [toasts, toast] = useToasts();
  const closeSheet = useCallback(() => setMoreSheet(false), []);

  const team: Member[] = useMemo(
    () => [
      { initials: initialsOf(ownerName) || "MR", name: ownerName, hue: 206 },
      { initials: "JO", name: "Jonah Okafor", hue: 162 },
      { initials: "AP", name: "Ana Petrova", hue: 12 },
      { initials: "LT", name: "Leo Tanaka", hue: 181 },
      { initials: "PS", name: "Priya Shah", hue: 330 },
    ],
    [ownerName],
  );

  const go = useCallback(
    (v: View) => {
      setView(v);
      mainRef.current?.scrollTo({ top: 0 });
      if (window.matchMedia("(max-width: 1023.98px)").matches) {
        const top = rootRef.current?.getBoundingClientRect().top ?? 0;
        if (top < 0) window.scrollBy({ top, behavior: reduce ? "auto" : "smooth" });
      }
    },
    [reduce],
  );

  const setThemeTo = (next: CorbelTheme, origin?: HTMLElement | null) => {
    if (next === theme) return;
    switchThemeWithWipe(
      next,
      (t) => {
        /* set the attribute at once so the view transition captures the new look */
        if (rootRef.current) rootRef.current.dataset.theme = t;
        setTheme(t);
      },
      origin,
      reduce,
    );
  };

  const advance = (id: string) => {
    const order = orders.find((o) => o.id === id);
    const next = order ? FLOW[FLOW.indexOf(order.status) + 1] : undefined;
    if (!next) return;
    setOrders((os) =>
      os.map((o) =>
        o.id === id ? { ...o, status: next, history: [...o.history, { status: next, ago: 0, by: ownerName }] } : o,
      ),
    );
    toast(`Order ${id} marked as ${STATUS_LABEL[next].toLowerCase()}`);
  };

  /*
   * From lg up the page is locked to the window and only <main> scrolls, so a
   * wheel over the dock, top bar or side margins would do nothing. Hand those
   * wheels to <main>. Dialogs and sheets keep their own scrolling.
   */
  const forwardWheel = (e: WheelEvent<HTMLDivElement>) => {
    const main = mainRef.current;
    const target = e.target as Element;
    if (!main || main.contains(target) || target.closest('[role="dialog"]')) return;
    if (getComputedStyle(main).overflowY !== "auto") return;
    /* deltaMode: 0 pixels, 1 lines, 2 pages */
    const unit = [1, 16, main.clientHeight][e.deltaMode] ?? 1;
    main.scrollBy({ top: e.deltaY * unit });
  };

  const openOrders = orders.filter(isOpen).length;
  const locked = isFull(view);
  const currentTab = tabOf(view);
  const subs = currentTab ? SUBS[currentTab] : undefined;
  const currentInSheet = PAGES[view].full === true || view === "settings";
  // Navigation callbacks touch refs only after a click.
  const phoneItems = (["dashboard", "orders"] as const).map((id) => ({
    ...PAGES[id],
    current: view === id,
    badge: id === "orders" ? openOrders : undefined,
    // eslint-disable-next-line react-hooks/refs
    onClick: () => go(id),
  }));
  const railItems = (["workspace", "settings", "help"] as const).map((id) => ({
    ...PAGES[id],
    current: view === id,
    locked: PAGES[id].full,
    // eslint-disable-next-line react-hooks/refs
    onClick: () => go(id),
  }));

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={rootRef}
        onWheel={forwardWheel}
        data-theme={theme}
        data-palette={palette}
        className={`cb relative isolate w-full min-w-0 overflow-x-clip lg:h-dvh lg:overflow-hidden ${className}`}
      >
        <style>{STYLE}</style>
        <div className="cb-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden lg:absolute" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>

        <div className="relative mx-auto flex w-full max-w-[100rem] flex-col lg:h-full">
          <Dock
            label="Workspace and tools"
            phoneItems={phoneItems}
            railItems={railItems}
            more={{
              label: currentInSheet ? `More pages, showing ${PAGES[view].label}` : "More pages",
              expanded: moreSheet,
              on: currentInSheet,
              onToggle: () => setMoreSheet((open) => !open),
              buttonRef: moreButtonRef,
              controls: "cb-more-sheet",
            }}
            notifications={{
              label: "Notifications",
              title: "Notifications",
              unreadIds: unread,
              items: NOTICES,
              markAllLabel: "Mark all read",
              onMarkAllRead: () => setUnread(new Set()),
            }}
            theme={{
              value: theme,
              tip: "Theme",
              toLight: "Switch to light theme",
              toDark: "Switch to dark theme",
              onToggle: (el) => setThemeTo(theme === "dark" ? "light" : "dark", el),
            }}
          />
          <TopBar
            brand={
              <button
                type="button"
                onClick={() => go("dashboard")}
                className="inline-flex min-w-0 items-center gap-2.5 rounded-[14px] text-start"
                aria-label={`${storeName}: dashboard`}
              >
                <span className="grid h-10 w-10 flex-none place-items-center rounded-[13px] bg-(--cb-pill) text-(--cb-on-pill)">
                  <Logo className="h-5 w-5" />
                </span>
                <span className="grid min-w-0 leading-[1.2]">
                  <b className="truncate text-[17px] font-bold tracking-[-0.02em] max-md:text-[15px]">{storeName}</b>
                  <small className="cb-muted text-xs whitespace-nowrap max-xl:hidden">Online and two shops</small>
                </span>
              </button>
            }
            tabs={TABS.map((id) => ({
              ...PAGES[id],
              count: id === "orders" ? openOrders : undefined,
              locked: PAGES[id].full,
            }))}
            current={currentTab}
            tabsLabel="Primary"
            moreLabel="More"
            moreShowing={(label) => `, showing ${label}`}
            end={
              <>
                <div
                  className="flex px-1 max-xl:hidden"
                  aria-label={`Team online: ${team.length - 1} people`}
                  role="img"
                >
                  {team.slice(0, 3).map((member, index) => (
                    <span key={member.initials} className="relative -ms-1.5 first:ms-0" style={{ zIndex: 4 - index }}>
                      <Avatar m={member} size={28} ring />
                    </span>
                  ))}
                  {team.length > 3 && (
                    <span className="cb-muted relative -ms-1.5 grid h-7 w-7 place-items-center rounded-full bg-(--cb-glass-3) text-[11px] font-bold shadow-[0_0_0_2px_var(--cb-bg)]">
                      +{team.length - 3}
                    </span>
                  )}
                </div>
                <span
                  className="grid h-11 w-11 place-items-center rounded-full bg-(--cb-glass-2) p-0.5 shadow-[inset_0_0_0_1px_var(--cb-rim)]"
                  title={team[0]?.name}
                >
                  {team[0] && <Avatar m={team[0]} size={38} />}
                </span>
              </>
            }
            onSelect={(id) => go(id)}
          />

          <main
            ref={mainRef}
            className={`cb-scroll min-w-0 flex-1 px-4 pb-30 sm:px-6 lg:overflow-y-auto lg:pr-7 lg:pb-10 lg:pl-26 ${locked ? "lg:flex lg:flex-col" : ""}`}
          >
            <PageHead
              title={TITLES[view]}
              subs={subs?.map((item) => ({ ...item, locked: PAGES[item.id].full }))}
              subValue={view}
              subLabel="In this section"
              aside={<LiveShoppers />}
              onSelect={(id) => go(id as View)}
            />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={view}
                className={locked ? "flex flex-col lg:flex-1" : undefined}
                exit={{ opacity: 0, y: -8, transition: { duration: 0.2 } }}
              >
                {view === "dashboard" && <DashboardView storeName={storeName} onGo={go} toast={toast} />}
                {view === "orders" && <OrdersView orders={orders} onOpen={setOpenOrder} />}
                {view === "settings" && (
                  <SettingsView
                    theme={theme}
                    palette={palette}
                    onTheme={setThemeTo}
                    onPalette={setPalette}
                    owner={ownerName}
                    store={storeName}
                    onSave={({ name, store }) => {
                      setOwnerName(name);
                      setStoreName(store);
                    }}
                    toast={toast}
                    team={team}
                  />
                )}
                {locked && <LockedView id={view} />}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        <AnimatePresence>
          {moreSheet && (
            <MoreSheet
              id="cb-more-sheet"
              title="More"
              closeLabel="Close more pages"
              groups={PHONE_MORE.map((group) => ({
                ...group,
                items: group.items.map((item) => ({
                  ...PAGES[item.id],
                  sub: item.sub,
                  current: item.id === view,
                  locked: PAGES[item.id].full,
                })),
              }))}
              onGo={(id) => go(id as View)}
              onClose={closeSheet}
              triggerRef={moreButtonRef}
            />
          )}
        </AnimatePresence>
        <OrderSheet
          order={orders.find((o) => o.id === openOrder) ?? null}
          onClose={() => setOpenOrder(null)}
          onAdvance={advance}
        />
        <Toasts toasts={toasts} />
      </div>
    </MotionConfig>
  );
}
