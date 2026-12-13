"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { PillTabs, type PillItem } from "../components/pill-tabs";
import { TABS_NARROW } from "../data/navigation";
import { useMedia } from "../lib/hooks";
import { MoreMenu } from "./more-menu";

export function TopBar<T extends string>({
  brand,
  tabs,
  current,
  tabsLabel,
  moreLabel,
  moreShowing,
  end,
  onSelect,
}: Readonly<{
  brand: ReactNode;
  tabs: readonly (PillItem<T> & { icon: LucideIcon })[];
  current: T | null;
  tabsLabel: string;
  moreLabel: string;
  moreShowing: (label: string) => string;
  end: ReactNode;
  onSelect?: (value: T) => void;
}>) {
  const [moreMenu, setMoreMenu] = useState(false);
  const tabsWrap = useRef<HTMLDivElement>(null);
  const moreTabRef = useRef<HTMLElement | null>(null);
  const wideTabs = useMedia("(min-width: 1440px)");
  const closeMenu = useCallback(() => setMoreMenu(false), []);
  useEffect(() => {
    if (!wideTabs) return;
    const timer = window.setTimeout(closeMenu, 0);
    return () => window.clearTimeout(timer);
  }, [wideTabs, closeMenu]);
  const shownTabs = wideTabs ? tabs : tabs.slice(0, TABS_NARROW);
  const overTabs = wideTabs ? [] : tabs.slice(TABS_NARROW);
  const currentMore = overTabs.find((item) => item.id === current);
  const value = currentMore ? "more" : current;
  const tabItems: PillItem<T | "more">[] = [
    ...shownTabs,
    ...(overTabs.length
      ? [
          {
            id: "more" as const,
            label: moreLabel,
            current: false,
            trail: (
              <ChevronDown
                size={14}
                strokeWidth={2.4}
                aria-hidden="true"
                className={`-ms-0.5 transition-transform ${moreMenu ? "rotate-180" : ""}`}
              />
            ),
            sr: currentMore ? moreShowing(currentMore.label) : undefined,
            attrs: { "aria-expanded": moreMenu, "aria-controls": moreMenu ? "cb-more-menu" : undefined },
          },
        ]
      : []),
  ];
  return (
    <header className="cb-in-top relative z-30 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3.5 px-4 pt-4 pb-3 sm:px-6 lg:grid-cols-[auto_1fr_auto] lg:gap-5 lg:ps-26 lg:pe-7 lg:pt-5.5 lg:pb-5">
      {brand}
      <div ref={tabsWrap} className="relative hidden min-w-0 justify-self-center lg:block">
        <PillTabs<T | "more">
          variant="ink"
          label={tabsLabel}
          value={value}
          items={tabItems}
          onSelect={(id) => {
            if (id === "more") {
              moreTabRef.current = tabsWrap.current?.querySelector<HTMLElement>('[data-tab="more"]') ?? null;
              setMoreMenu((open) => !open);
              return;
            }
            closeMenu();
            onSelect?.(id as T);
          }}
        />
        <AnimatePresence>
          {moreMenu && overTabs.length > 0 && (
            <MoreMenu
              items={overTabs}
              current={current}
              onGo={(id) => onSelect?.(id as T)}
              onClose={closeMenu}
              triggerRef={moreTabRef}
            />
          )}
        </AnimatePresence>
      </div>
      <div className="flex items-center gap-2.5 justify-self-end">{end}</div>
    </header>
  );
}
