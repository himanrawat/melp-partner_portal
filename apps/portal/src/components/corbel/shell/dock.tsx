"use client";
/* eslint-disable react-hooks/refs -- passed trigger ref is attached to the button; values are read only in events */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell, Lock, Moon, MoreHorizontal, Sun, type LucideIcon } from "lucide-react";
import { Link } from "../../../i18n/navigation";
import { BACK } from "../lib/motion";
import { NotificationsPanel, type NoticeItem } from "./notifications-panel";

export type DockItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  href?: string;
  onClick?: (el: HTMLElement) => void;
  current?: boolean;
  locked?: boolean;
  badge?: number;
};

export function Dock({
  label,
  phoneItems,
  railItems,
  more,
  notifications,
  theme,
}: Readonly<{
  label: string;
  phoneItems: readonly DockItem[];
  railItems: readonly DockItem[];
  more?: {
    label: string;
    expanded: boolean;
    on?: boolean;
    onToggle: () => void;
    buttonRef: RefObject<HTMLButtonElement | null>;
    controls: string;
  };
  notifications: {
    label: string;
    title: string;
    unreadIds?: ReadonlySet<string>;
    items?: readonly NoticeItem[];
    empty?: ReactNode;
    markAllLabel?: string;
    onMarkAllRead?: () => void;
  };
  theme: { value: "light" | "dark"; tip: string; toLight: string; toDark: string; onToggle: (el: HTMLElement) => void };
}>) {
  const [bell, setBell] = useState(false);
  const bellRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!bell) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setBell(false);
        bellRef.current?.focus();
      }
    };
    const onDown = (event: PointerEvent) => {
      if (!navRef.current?.contains(event.target as Node)) setBell(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [bell]);
  const renderItem = (item: DockItem, placement: string) => {
    const content = (
      <>
        <item.icon size={18} aria-hidden="true" />
        {item.badge !== undefined && item.badge > 0 && (
          <span className="absolute end-px top-0.5 h-[18px] min-w-[18px] rounded-full bg-[var(--cb-coral)] px-[5px] text-center text-[11px] leading-[18px] font-bold text-[#14202a]">
            {item.badge}
          </span>
        )}
        {item.locked && (
          <Lock size={9} strokeWidth={2.6} aria-hidden="true" className="absolute end-2 bottom-2 opacity-60" />
        )}
        <span className="cb-tipr">{item.label}</span>
      </>
    );
    if (item.href)
      return (
        <Link
          key={item.id}
          href={item.href}
          className={`cb-dock-btn ${placement}`}
          aria-label={item.label}
          aria-current={item.current ? "page" : undefined}
        >
          {content}
        </Link>
      );
    return (
      <button
        key={item.id}
        type="button"
        className={`cb-dock-btn ${placement}`}
        aria-label={item.label}
        aria-current={item.current ? "page" : undefined}
        onClick={(event) => item.onClick?.(event.currentTarget)}
      >
        {content}
      </button>
    );
  };
  const themeLabel = theme.value === "dark" ? theme.toLight : theme.toDark;
  const ThemeIcon = theme.value === "dark" ? Sun : Moon;
  return (
    <div className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex justify-center lg:absolute lg:inset-x-auto lg:start-5 lg:top-0 lg:bottom-0 lg:items-center">
      <nav
        ref={navRef}
        aria-label={label}
        className="cb-in-dock relative flex gap-1 rounded-full bg-(--cb-dock) p-1.5 text-(--cb-on-dock) shadow-[0_20px_40px_-18px_rgba(10,20,30,.5)] lg:flex-col lg:p-2 [.cb[data-theme=dark]_&]:shadow-[inset_0_0_0_1px_var(--cb-line),0_20px_40px_-18px_rgba(0,0,0,.6)] [.cb[data-theme=dark]_&]:backdrop-blur-[18px]"
      >
        {phoneItems.map((item) => renderItem(item, "lg:hidden"))}
        {more && (
          <button
            ref={more.buttonRef}
            type="button"
            onClick={() => {
              setBell(false);
              more.onToggle();
            }}
            aria-label={more.label}
            aria-expanded={more.expanded}
            aria-haspopup="dialog"
            aria-controls={more.expanded ? more.controls : undefined}
            data-on={more.on ? "true" : undefined}
            className="cb-dock-btn lg:hidden"
          >
            <MoreHorizontal size={18} aria-hidden="true" />
            <span className="cb-tipr">{more.label}</span>
          </button>
        )}
        {(phoneItems.length > 0 || more) && (
          <span className="mx-1 my-2.5 w-px bg-white/15 lg:hidden" aria-hidden="true" />
        )}
        {railItems.map((item) => renderItem(item, "max-lg:hidden"))}
        <span className="mx-1 my-2.5 w-px bg-white/15 lg:mx-2.5 lg:my-1 lg:h-px lg:w-auto" aria-hidden="true" />
        <button
          ref={bellRef}
          type="button"
          onClick={() => setBell((open) => !open)}
          aria-label={notifications.label}
          aria-expanded={bell}
          aria-haspopup="dialog"
          className="cb-dock-btn"
        >
          <Bell size={18} aria-hidden="true" />
          {notifications.unreadIds && notifications.unreadIds.size > 0 && (
            <span
              className="absolute end-2.75 top-2.5 h-2 w-2 rounded-full bg-(--cb-down) shadow-[0_0_0_2px_var(--cb-dock)]"
              aria-hidden="true"
            />
          )}
          <span className="cb-tipr">{notifications.label}</span>
        </button>
        <button
          type="button"
          onClick={(event) => theme.onToggle(event.currentTarget)}
          aria-label={themeLabel}
          className="cb-dock-btn"
        >
          <motion.span
            key={theme.value}
            className="inline-flex"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, ease: BACK }}
          >
            <ThemeIcon size={18} aria-hidden="true" />
          </motion.span>
          <span className="cb-tipr">{theme.tip}</span>
        </button>
        <AnimatePresence>
          {bell && (
            <NotificationsPanel
              title={notifications.title}
              items={notifications.items}
              unreadIds={notifications.unreadIds}
              empty={notifications.empty}
              markAllLabel={notifications.markAllLabel}
              onMarkAllRead={notifications.onMarkAllRead}
            />
          )}
        </AnimatePresence>
      </nav>
    </div>
  );
}
