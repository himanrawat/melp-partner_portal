"use client";

import { motion } from "motion/react";
import { NOTICES } from "../data/notices";
import { relTime } from "../lib/format";
import { BACK } from "../lib/motion";

/** The bell's popover: recent notices, unread ones tinted. Render inside AnimatePresence. */
export function NotificationsPanel({ unread, onMarkAllRead }: Readonly<{ unread: Set<string>; onMarkAllRead: () => void }>) {
  return (
    <div className="absolute bottom-[calc(100%+10px)] left-1/2 w-[min(360px,calc(100vw-24px))] -translate-x-1/2 lg:bottom-auto lg:left-[calc(100%+14px)] lg:top-1/2 lg:translate-x-0 lg:-translate-y-1/2">
      <motion.div
        role="dialog"
        aria-label="Notifications"
        className="cb-float overflow-hidden rounded-[22px] text-[var(--cb-text)]"
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 4, transition: { duration: 0.15 } }}
        transition={{ duration: 0.35, ease: BACK }}
      >
        <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-4 py-3.5">
          <b className="text-sm font-bold">Notifications</b>
          <button type="button" className="text-[12.5px] font-semibold text-[var(--cb-primary-ink)] hover:underline" onClick={onMarkAllRead}>
            Mark all read
          </button>
        </div>
        <ul className="m-0 list-none p-0">
          {NOTICES.map((n, i) => {
            const on = unread.has(n.id);
            return (
              <motion.li
                key={n.id}
                className={`flex gap-[11px] border-b border-[var(--cb-line)] px-4 py-3 transition-colors last:border-b-0 ${on ? "bg-[color-mix(in_srgb,var(--cb-primary-soft)_55%,transparent)]" : ""}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 + i * 0.04, duration: 0.4 }}
              >
                <span className="cb-well grid h-8 w-8 flex-none place-items-center rounded-full text-[var(--cb-primary)]">
                  <n.icon size={16} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <p className="text-[13.5px]">{n.text}</p>
                  <small className="cb-faint text-xs">
                    {relTime(n.ago)}
                    {on ? " · new" : ""}
                  </small>
                </span>
              </motion.li>
            );
          })}
        </ul>
      </motion.div>
    </div>
  );
}
