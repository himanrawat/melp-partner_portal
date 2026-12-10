"use client";

import { useCallback, useMemo, useRef, useState, type WheelEvent } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { DashboardView } from "./dashboard/dashboard-view";
import { isFull, type View } from "./data/navigation";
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
import { PageHead } from "./shell/page-head";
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
    setOrders((os) => os.map((o) => (o.id === id ? { ...o, status: next, history: [...o.history, { status: next, ago: 0, by: ownerName }] } : o)));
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

  return (
    <MotionConfig reducedMotion="user">
      <div ref={rootRef} onWheel={forwardWheel} data-theme={theme} data-palette={palette} className={`cb relative isolate w-full min-w-0 overflow-x-clip lg:h-dvh lg:overflow-hidden ${className}`}>
        <style>{STYLE}</style>
        <div className="cb-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden lg:absolute" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>

        <div className="relative mx-auto flex w-full max-w-[100rem] flex-col lg:h-full">
          <Dock
            view={view}
            theme={theme}
            openOrders={openOrders}
            moreSheetOpen={moreSheet}
            moreButtonRef={moreButtonRef}
            onGo={go}
            onToggleMoreSheet={() => setMoreSheet((o) => !o)}
            onToggleTheme={(el) => setThemeTo(theme === "dark" ? "light" : "dark", el)}
          />
          <TopBar storeName={storeName} team={team} view={view} openOrders={openOrders} onGo={go} />

          <main ref={mainRef} className={`cb-scroll min-w-0 flex-1 px-4 pb-[120px] sm:px-6 lg:overflow-y-auto lg:pb-10 lg:pl-[104px] lg:pr-7 ${locked ? "lg:flex lg:flex-col" : ""}`}>
            <PageHead view={view} onGo={go} />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={view} className={locked ? "flex flex-col lg:flex-1" : undefined} exit={{ opacity: 0, y: -8, transition: { duration: 0.2 } }}>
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

        <AnimatePresence>{moreSheet && <MoreSheet view={view} onGo={go} onClose={closeSheet} triggerRef={moreButtonRef} />}</AnimatePresence>
        <OrderSheet order={orders.find((o) => o.id === openOrder) ?? null} onClose={() => setOpenOrder(null)} onAdvance={advance} />
        <Toasts toasts={toasts} />
      </div>
    </MotionConfig>
  );
}
