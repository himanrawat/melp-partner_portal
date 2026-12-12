"use client";

import { useCallback, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell, BellOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { CALM } from "../../components/shell/motion";
import { useDismiss } from "../../components/shell/use-dismiss";
import { TOP_BAR_BUTTON } from "./top-bar-button";

/**
 * Under the bell, aligned to its end edge. On phones the bell is not at the
 * screen edge, so the panel spans the screen just under the top bar instead
 * (top-18 clears the bar's 68px height).
 */
const PANEL_POSITION = "fixed inset-x-3 top-18 sm:absolute sm:inset-x-auto sm:inset-e-0 sm:top-[calc(100%+8px)] sm:w-[340px]";

/**
 * The top bar's bell and its popover, styled after the Corbel template's. There is no
 * notifications feed yet (the `notifications` module is planned in
 * docs/PHASES.md), so the panel says so plainly and the bell carries no
 * unread mark; it must not show invented notices.
 */
export function NotificationsButton() {
  const t = useTranslations("Nav");
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, boxRef, triggerRef);
  return (
    <div ref={boxRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={t("notifications")}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={TOP_BAR_BUTTON}
      >
        <Bell size={18} strokeWidth={1.6} aria-hidden="true" />
      </button>
      <AnimatePresence>
        {open && (
          <div className={`z-50 ${PANEL_POSITION}`}>
            <motion.section
              id={panelId}
              aria-label={t("notifications")}
              className="m-float overflow-hidden rounded-[22px] text-(--m-text)"
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 4, transition: { duration: 0.14 } }}
              transition={{ duration: 0.3, ease: CALM }}
            >
              <h2 className="border-b border-(--m-line) px-4 py-3.5 text-[14px] font-bold">{t("notifications")}</h2>
              <div className="flex items-start gap-3 px-4 py-5">
                <span className="m-well grid h-9 w-9 flex-none place-items-center rounded-full"><BellOff size={16} strokeWidth={1.7} aria-hidden="true" /></span>
                <div className="grid gap-0.5">
                  <p className="text-[13.5px] font-semibold">{t("notificationsEmptyTitle")}</p>
                  <p className="m-muted text-[12.5px] leading-relaxed">{t("notificationsEmptyBody")}</p>
                </div>
              </div>
            </motion.section>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
