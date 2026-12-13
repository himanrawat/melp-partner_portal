"use client";
import type { ReactNode } from "react";
import { motion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { relTime } from "../lib/format";
import { BACK } from "../lib/motion";

export type NoticeItem = { id: string; icon: LucideIcon; text: string; ago: number };

export function NotificationsPanel({
  title,
  items = [],
  unreadIds,
  empty,
  markAllLabel,
  onMarkAllRead,
}: Readonly<{
  title: string;
  items?: readonly NoticeItem[];
  unreadIds?: ReadonlySet<string>;
  empty?: ReactNode;
  markAllLabel?: string;
  onMarkAllRead?: () => void;
}>) {
  return (
    <div className="absolute start-1/2 bottom-[calc(100%+10px)] w-[min(360px,calc(100vw-24px))] -translate-x-1/2 lg:start-[calc(100%+14px)] lg:top-1/2 lg:bottom-auto lg:translate-x-0 lg:-translate-y-1/2 rtl:translate-x-1/2 lg:rtl:translate-x-0">
      <motion.div
        role="dialog"
        aria-label={title}
        className="cb-float overflow-hidden rounded-[22px] text-(--cb-text)"
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 4, transition: { duration: 0.15 } }}
        transition={{ duration: 0.35, ease: BACK }}
      >
        <div className="flex items-center justify-between border-b border-(--cb-line) px-4 py-3.5">
          <b className="text-sm font-bold">{title}</b>
          {onMarkAllRead && (
            <button
              type="button"
              className="text-[12.5px] font-semibold text-(--cb-primary-ink) hover:underline"
              onClick={onMarkAllRead}
            >
              {markAllLabel}
            </button>
          )}
        </div>
        {items.length ? (
          <ul className="m-0 list-none p-0">
            {items.map((notice, index) => {
              const unread = unreadIds?.has(notice.id);
              return (
                <motion.li
                  key={notice.id}
                  className={`flex gap-2.75 border-b border-(--cb-line) px-4 py-3 transition-colors last:border-b-0 ${unread ? "bg-[color-mix(in_srgb,var(--cb-primary-soft)_55%,transparent)]" : ""}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.05 + index * 0.04, duration: 0.4 }}
                >
                  <span className="cb-well grid h-8 w-8 flex-none place-items-center rounded-full text-(--cb-primary)">
                    <notice.icon size={16} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <p className="text-[13.5px]">{notice.text}</p>
                    <small className="cb-faint text-xs">{relTime(notice.ago)}</small>
                  </span>
                </motion.li>
              );
            })}
          </ul>
        ) : (
          empty
        )}
      </motion.div>
    </div>
  );
}
