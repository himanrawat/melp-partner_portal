"use client";

import { useEffect, useState, type RefObject } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell, CircleHelp, Kanban, Lock, Moon, MoreHorizontal, Settings, ShoppingCart, Sun, type LucideIcon } from "lucide-react";
import { Logo } from "../components/logo";
import { PAGES, type View } from "../data/navigation";
import { BACK, EXPO } from "../lib/motion";
import type { CorbelTheme } from "../types";
import { NotificationsPanel } from "./notifications-panel";

type DockButton = {
  id: string;
  label: string;
  icon: LucideIcon;
  onClick: (el: HTMLButtonElement) => void;
  current?: boolean;
  expanded?: boolean;
  bell?: boolean;
  locked?: boolean;
  className?: string;
};

const BADGE = "absolute right-px top-0.5 h-[18px] min-w-[18px] rounded-full bg-[var(--cb-coral)] px-[5px] text-center text-[11px] font-bold leading-[18px] text-[#14202a]";

/**
 * The dock: a dark pill at the left edge (lg+), a bar at the bottom below.
 * It owns the notifications popover; the phone's More sheet is rendered by
 * the shell, and this only toggles it.
 */
export function Dock({
  view,
  theme,
  openOrders,
  moreSheetOpen,
  moreButtonRef,
  onGo,
  onToggleMoreSheet,
  onToggleTheme,
}: Readonly<{
  view: View;
  theme: CorbelTheme;
  openOrders: number;
  moreSheetOpen: boolean;
  moreButtonRef: RefObject<HTMLButtonElement | null>;
  onGo: (v: View) => void;
  onToggleMoreSheet: () => void;
  onToggleTheme: (el: HTMLElement) => void;
}>) {
  const [bell, setBell] = useState(false);
  const [unread, setUnread] = useState<Set<string>>(() => new Set(["n1", "n2", "n3"]));
  const go = (v: View) => {
    setBell(false);
    onGo(v);
  };

  /* close the bell on Esc or an outside click */
  useEffect(() => {
    if (!bell) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBell(false);
    };
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest("[data-cb-bell]")) setBell(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [bell]);

  /* phones: the pages that are not on the dock live behind More */
  const inSheet = PAGES[view].full === true || view === "settings";
  const buttons: DockButton[] = [
    { id: "workspace", label: "Workspace", icon: Kanban, onClick: () => go("workspace"), current: view === "workspace", locked: true, className: "max-lg:hidden" },
    { id: "settings", label: "Settings", icon: Settings, onClick: () => go("settings"), current: view === "settings", className: "max-lg:hidden" },
    { id: "help", label: "Help center", icon: CircleHelp, onClick: () => go("help"), current: view === "help", locked: true, className: "max-lg:hidden" },
    {
      id: "more",
      label: "More pages",
      icon: MoreHorizontal,
      onClick: () => {
        setBell(false);
        onToggleMoreSheet();
      },
      expanded: moreSheetOpen,
      className: "lg:hidden",
    },
    { id: "bell", label: "Notifications", icon: Bell, onClick: () => setBell((b) => !b), expanded: bell, bell: true },
    { id: "theme", label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme", icon: theme === "dark" ? Sun : Moon, onClick: onToggleTheme },
  ];
  const labelFor = (b: DockButton) => {
    if (b.locked) return `${b.label}, full template page`;
    return b.id === "more" && inSheet ? `${b.label}, showing ${PAGES[view].label}` : b.label;
  };

  return (
    <div className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex justify-center lg:absolute lg:inset-x-auto lg:bottom-0 lg:left-5 lg:top-0 lg:items-center">
      <motion.nav
        aria-label="Workspace and tools"
        data-cb-bell=""
        className="relative flex gap-1 rounded-full bg-[var(--cb-dock)] p-1.5 text-[var(--cb-on-dock)] shadow-[0_20px_40px_-18px_rgba(10,20,30,.5)] lg:flex-col lg:p-2 [.cb[data-theme=dark]_&]:shadow-[inset_0_0_0_1px_var(--cb-line),0_20px_40px_-18px_rgba(0,0,0,.6)] [.cb[data-theme=dark]_&]:backdrop-blur-[18px]"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.7, ease: EXPO, delay: 0.1 }}
      >
        <button type="button" onClick={() => go("dashboard")} aria-current={view === "dashboard" ? "page" : undefined} aria-label="Dashboard" className="cb-dock-btn lg:hidden">
          <Logo className="h-[18px] w-[18px]" />
        </button>
        <button type="button" onClick={() => go("orders")} aria-current={view === "orders" ? "page" : undefined} aria-label={`Orders, ${openOrders} open`} className="cb-dock-btn lg:hidden">
          <ShoppingCart size={18} aria-hidden="true" />
          <span className={BADGE}>{openOrders}</span>
        </button>
        <span className="mx-1 my-2.5 w-px bg-white/15 lg:hidden" aria-hidden="true" />
        {buttons.map((b) => (
          <div key={b.id} className="contents">
            {b.id === "bell" && <span className="mx-1 my-2.5 w-px bg-white/15 lg:mx-2.5 lg:my-1 lg:h-px lg:w-auto" aria-hidden="true" />}
            <button
              type="button"
              ref={
                b.id === "more"
                  ? (el) => {
                      moreButtonRef.current = el;
                    }
                  : undefined
              }
              onClick={(e) => b.onClick(e.currentTarget)}
              aria-label={labelFor(b)}
              aria-current={b.current ? "page" : undefined}
              aria-expanded={b.bell || b.id === "more" ? b.expanded : undefined}
              aria-haspopup={b.bell || b.id === "more" ? "dialog" : undefined}
              aria-controls={b.id === "more" && b.expanded ? "cb-more-sheet" : undefined}
              data-on={b.id === "more" && inSheet ? "true" : undefined}
              className={`cb-dock-btn ${b.className ?? ""}`}
            >
              <motion.span
                key={b.id === "theme" ? theme : b.id}
                className="inline-flex"
                initial={b.id === "theme" ? { opacity: 0, scale: 0.8 } : false}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.45, ease: BACK }}
              >
                <b.icon size={18} aria-hidden="true" />
              </motion.span>
              {b.bell && unread.size > 0 && <span className="absolute right-[11px] top-[10px] h-2 w-2 rounded-full bg-[var(--cb-down)] shadow-[0_0_0_2px_var(--cb-dock)]" aria-hidden="true" />}
              {b.locked && <Lock size={9} strokeWidth={2.6} aria-hidden="true" className="absolute bottom-[8px] right-[8px] opacity-60" />}
              <span className="cb-tipr">{b.id === "theme" ? "Theme" : b.label}</span>
            </button>
          </div>
        ))}

        <AnimatePresence>{bell && <NotificationsPanel unread={unread} onMarkAllRead={() => setUnread(new Set())} />}</AnimatePresence>
      </motion.nav>
    </div>
  );
}
