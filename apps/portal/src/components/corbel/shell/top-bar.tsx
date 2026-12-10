"use client";

import { useCallback, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown } from "lucide-react";
import { Avatar } from "../components/avatar";
import { Logo } from "../components/logo";
import { PillTabs, type PillItem } from "../components/pill-tabs";
import { PAGES, TABS, TABS_NARROW, tabOf, type TabId, type View } from "../data/navigation";
import { useMedia } from "../lib/hooks";
import { EXPO } from "../lib/motion";
import type { Member } from "../types";
import { MoreMenu } from "./more-menu";

/** Store name, the primary tabs (all seven from 1440px, four and More below) and the team. */
export function TopBar({ storeName, team, view, openOrders, onGo }: Readonly<{ storeName: string; team: readonly Member[]; view: View; openOrders: number; onGo: (v: View) => void }>) {
  const [moreMenu, setMoreMenu] = useState(false);
  const tabsWrap = useRef<HTMLDivElement>(null);
  const moreTabRef = useRef<HTMLElement | null>(null);
  const wideTabs = useMedia("(min-width: 1440px)");
  const closeMenu = useCallback(() => setMoreMenu(false), []);
  /* the More menu only exists below 1440px: close it when the window widens */
  if (wideTabs && moreMenu) setMoreMenu(false);

  const go = (v: View) => {
    setMoreMenu(false);
    onGo(v);
  };
  const me = team[0];
  const curTab = tabOf(view);
  const shownTabs = wideTabs ? TABS : TABS.slice(0, TABS_NARROW);
  const overTabs = wideTabs ? [] : TABS.slice(TABS_NARROW);
  const curInMore = curTab !== null && overTabs.includes(curTab);
  const tabValue: TabId | "more" | null = curInMore ? "more" : curTab;
  const tabItems: PillItem<TabId | "more">[] = [
    ...shownTabs.map((id) => ({ id, label: PAGES[id].label, locked: PAGES[id].full, count: id === "orders" ? openOrders : undefined })),
    ...(overTabs.length
      ? [
          {
            id: "more" as const,
            label: "More",
            current: false,
            trail: <ChevronDown size={14} strokeWidth={2.4} aria-hidden="true" className={`-ml-0.5 transition-transform ${moreMenu ? "rotate-180" : ""}`} />,
            sr: curInMore && curTab ? `, showing ${PAGES[curTab].label}` : undefined,
            attrs: { "aria-expanded": moreMenu, "aria-controls": moreMenu ? "cb-more-menu" : undefined },
          },
        ]
      : []),
  ];

  return (
    <motion.header
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3.5 px-4 pb-3 pt-4 sm:px-6 lg:grid-cols-[auto_1fr_auto] lg:gap-5 lg:pb-5 lg:pl-[104px] lg:pr-7 lg:pt-[22px]"
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, ease: EXPO }}
    >
      <button type="button" onClick={() => go("dashboard")} className="inline-flex min-w-0 items-center gap-2.5 rounded-[14px] text-left" aria-label={`${storeName}: dashboard`}>
        <span className="grid h-10 w-10 flex-none place-items-center rounded-[13px] bg-[var(--cb-pill)] text-[var(--cb-on-pill)]">
          <Logo className="h-5 w-5" />
        </span>
        <span className="grid min-w-0 leading-[1.2]">
          <b className="truncate text-[17px] font-bold tracking-[-0.02em] max-md:text-[15px]">{storeName}</b>
          <small className="cb-muted whitespace-nowrap text-xs max-xl:hidden">Online and two shops</small>
        </span>
      </button>
      <div ref={tabsWrap} className="relative hidden min-w-0 justify-self-center lg:block">
        <PillTabs<TabId | "more">
          variant="ink"
          label="Primary"
          value={tabValue}
          onSelect={(v) => {
            if (v !== "more") {
              go(v);
              return;
            }
            moreTabRef.current = tabsWrap.current?.querySelector<HTMLElement>('[data-tab="more"]') ?? null;
            setMoreMenu((o) => !o);
          }}
          items={tabItems}
        />
        <AnimatePresence>{moreMenu && overTabs.length > 0 && <MoreMenu items={overTabs} view={view} onGo={go} onClose={closeMenu} triggerRef={moreTabRef} />}</AnimatePresence>
      </div>
      <div className="flex items-center gap-2.5 justify-self-end">
        <div className="flex px-1 max-xl:hidden" aria-label={`Team online: ${team.length - 1} people`} role="img">
          {team.slice(0, 3).map((m, i) => (
            <span key={m.initials} className="relative -ml-1.5 first:ml-0" style={{ zIndex: 4 - i }}>
              <Avatar m={m} size={28} ring />
            </span>
          ))}
          {team.length > 3 && (
            <span className="cb-muted relative -ml-1.5 grid h-7 w-7 place-items-center rounded-full bg-[var(--cb-glass-3)] text-[11px] font-bold shadow-[0_0_0_2px_var(--cb-bg)]">+{team.length - 3}</span>
          )}
        </div>
        {me && (
          <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--cb-glass-2)] p-0.5 shadow-[inset_0_0_0_1px_var(--cb-rim)]" title={me.name}>
            <Avatar m={me} size={38} />
            <span className="sr-only">Signed in as {me.name}</span>
          </span>
        )}
      </div>
    </motion.header>
  );
}
