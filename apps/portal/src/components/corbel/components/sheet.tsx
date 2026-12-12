"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { EXPO } from "../lib/motion";

const FOCUSABLE = "a[href],button,input,select,textarea,[tabindex]:not([tabindex='-1'])";

/** Keeps Tab and Shift+Tab inside the open sheet, as a modal dialog requires. */
function containFocus(e: KeyboardEvent, panel: HTMLElement | null) {
  if (e.key !== "Tab" || !panel) return;
  const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute("disabled") && el.offsetParent !== null);
  const first = items.at(0);
  const last = items.at(-1);
  if (!first || !last) return;
  const inside = panel.contains(document.activeElement);
  if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
}

/**
 * A side sheet that floats inside the window, like a drawer card. Pass
 * `closeLabel` with translated copy outside the template.
 */
export function Sheet({ open, onClose, title, children, footer, closeLabel = "Close" }: Readonly<{ open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; closeLabel?: string }>) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLElement | null>(null);
  /*
   * The latest onClose, read by the key handler: the effect below runs only
   * when the sheet opens or closes, so a caller passing a new function each
   * render does not move focus back to the page and on to the close button.
   */
  const closeLatest = useRef(onClose);
  useEffect(() => {
    closeLatest.current = onClose;
  }, [onClose]);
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
    window.addEventListener("keydown", onKey);
    return () => { window.clearTimeout(t); window.removeEventListener("keydown", onKey); back.current?.focus(); };
  }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-70">
          <motion.div className="absolute inset-0 bg-[rgba(14,24,32,.28)] backdrop-blur-[6px] [.cb[data-theme=dark]_&]:bg-black/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} onClick={onClose} />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === "string" ? title : "Details"}
            className="cb-float absolute bottom-3 right-3 top-3 flex w-[min(460px,calc(100vw-24px))] flex-col overflow-hidden rounded-[28px] max-sm:inset-0 max-sm:w-full max-sm:rounded-none"
            initial={{ x: "105%" }}
            animate={{ x: 0 }}
            exit={{ x: "105%" }}
            transition={{ duration: 0.55, ease: EXPO }}
          >
            <div className="flex items-center gap-2.5 border-b border-(--cb-line) px-5.5 py-5">
              <h2 className="text-[22px] font-bold tracking-[-0.02em]">{title}</h2>
              <button ref={closeRef} type="button" onClick={onClose} aria-label={closeLabel} className="cb-muted ms-auto grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-(--cb-well) hover:text-(--cb-text)"><X size={18} aria-hidden="true" /></button>
            </div>
            {/* tabIndex 0: a scrolling body with no control inside must still scroll from the keyboard (WCAG 2.1.1) */}
            <div tabIndex={0} role="region" aria-label={typeof title === "string" ? title : "Details"} className="cb-scroll grid flex-1 content-start gap-4.5 overflow-y-auto p-5.5 focus-visible:-outline-offset-2">{children}</div>
            {footer && <div className="flex items-center justify-end gap-2 border-t border-(--cb-line) px-5.5 py-3.5 max-sm:pb-[max(14px,env(safe-area-inset-bottom))]">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
