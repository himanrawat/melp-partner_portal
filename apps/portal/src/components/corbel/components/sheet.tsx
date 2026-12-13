"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { EXPO } from "../lib/motion";

const FOCUSABLE = "a[href],button,input,select,textarea,[tabindex]:not([tabindex='-1'])";

/** Keeps Tab and Shift+Tab inside the open sheet, as a modal dialog requires. */
function containFocus(e: KeyboardEvent, panel: HTMLElement | null) {
  if (e.key !== "Tab" || !panel) return;
  const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => !el.hasAttribute("disabled") && el.offsetParent !== null,
  );
  const first = items.at(0);
  const last = items.at(-1);
  if (!first || !last) return;
  const inside = panel.contains(document.activeElement);
  if (e.shiftKey && (document.activeElement === first || !inside)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
    e.preventDefault();
    first.focus();
  }
}

/**
 * A side sheet that floats inside the window, like a drawer card. Pass
 * `closeLabel` with translated copy outside the template.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  closeLabel = "Close",
  returnFocusTo,
}: Readonly<{
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  closeLabel?: string;
  /**
   * Asked once the sheet has finished sliding away: the id of the element to
   * focus instead of the one that opened it (say, a list heading after a
   * send), null to return focus to the opener, or false to leave focus where
   * it is (another sheet has opened in its place and holds it).
   */
  returnFocusTo?: () => string | false | null;
}>) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLElement | null>(null);
  /*
   * The latest onClose, read by the key handler: the effect below runs only
   * when the sheet opens or closes, so a caller passing a new function each
   * render does not move focus back to the page and on to the close button.
   */
  const closeLatest = useRef(onClose);
  const returnLatest = useRef(returnFocusTo);
  useEffect(() => {
    closeLatest.current = onClose;
    returnLatest.current = returnFocusTo;
  }, [onClose, returnFocusTo]);
  /*
   * Focus leaves the sheet only once it is gone: until its exit animation ends
   * it is still a visible modal, so nothing behind it takes focus earlier.
   */
  /* while the sheet slides away it is still a modal on screen: Tab stays inside it until it is gone */
  const exitTrap = useRef<((e: KeyboardEvent) => void) | null>(null);
  const releaseTrap = () => {
    if (exitTrap.current !== null) window.removeEventListener("keydown", exitTrap.current);
    exitTrap.current = null;
  };
  useEffect(() => releaseTrap, []);
  const restoreFocus = () => {
    releaseTrap();
    const id = returnLatest.current?.() ?? null;
    const opener = back.current;
    back.current = null;
    if (id === false) return;
    const target = id === null ? opener : document.getElementById(id);
    if (target?.isConnected) target.focus();
  };
  useEffect(() => {
    if (!open) return;
    back.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const t = window.setTimeout(() => closeRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      // a control inside (an open menu) that handled Escape keeps the sheet open
      if (e.defaultPrevented) return;
      if (e.key === "Escape") closeLatest.current();
      else containFocus(e, panelRef.current);
    };
    releaseTrap();
    // the panel is mounted with the open sheet; the exit trap keeps using it while it slides away
    const panel = panelRef.current;
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      const trap = (e: KeyboardEvent) => containFocus(e, panel);
      exitTrap.current = trap;
      window.addEventListener("keydown", trap);
    };
  }, [open]);
  /* the sheet sits at the inline end and slides in from it, so it mirrors in right-to-left pages (read when it renders: it only opens in the browser) */
  const offscreen = typeof document !== "undefined" && document.documentElement.dir === "rtl" ? "-105%" : "105%";
  return (
    <AnimatePresence onExitComplete={restoreFocus}>
      {open && (
        <div className="fixed inset-0 z-70">
          <motion.div
            className="absolute inset-0 bg-[rgba(14,24,32,.28)] backdrop-blur-[6px] [.cb[data-theme=dark]_&]:bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === "string" ? title : "Details"}
            className="cb-float absolute end-3 top-3 bottom-3 flex w-[min(460px,calc(100vw-24px))] flex-col overflow-hidden rounded-[28px] max-sm:inset-0 max-sm:w-full max-sm:rounded-none"
            initial={{ x: offscreen }}
            animate={{ x: 0 }}
            exit={{ x: offscreen }}
            transition={{ duration: 0.55, ease: EXPO }}
          >
            <div className="flex items-center gap-2.5 border-b border-(--cb-line) px-5.5 py-5">
              <h2 className="text-[22px] font-bold tracking-[-0.02em]">{title}</h2>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="cb-muted ms-auto grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-(--cb-well) hover:text-(--cb-text)"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            {/* tabIndex 0: a scrolling body with no control inside must still scroll from the keyboard (WCAG 2.1.1) */}
            <div
              tabIndex={0}
              role="region"
              aria-label={typeof title === "string" ? title : "Details"}
              className="cb-scroll grid flex-1 content-start gap-4.5 overflow-y-auto p-5.5 focus-visible:-outline-offset-2"
            >
              {children}
            </div>
            {footer && (
              <div className="flex items-center justify-end gap-2 border-t border-(--cb-line) px-5.5 py-3.5 max-sm:pb-[max(14px,env(safe-area-inset-bottom))]">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
