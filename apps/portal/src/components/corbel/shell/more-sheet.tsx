"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import { motion } from "motion/react";
import { Lock, X } from "lucide-react";
import { PAGES, PHONE_MORE, View } from "../data/navigation";
import { BACK } from "../lib/motion";

/* ── The phone's More sheet ────────────────────────────────────────────── */
export function MoreSheet({ view, onGo, onClose, triggerRef }: Readonly<{ view: View; onGo: (v: View) => void; onClose: () => void; triggerRef: RefObject<HTMLButtonElement | null> }>) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => { onClose(); triggerRef.current?.focus(); }, [onClose, triggerRef]);
  useEffect(() => {
    (ref.current?.querySelector<HTMLElement>("[aria-current=page]") ?? ref.current?.querySelector<HTMLElement>("[data-sheet-item]"))?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "Tab" || !ref.current) return;
      const els = [...ref.current.querySelectorAll<HTMLElement>("button")];
      const first = els[0], last = els.at(-1);
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const mq = window.matchMedia("(min-width: 1024px)");
    const wide = () => { if (mq.matches) onClose(); };
    document.addEventListener("keydown", onKey);
    mq.addEventListener("change", wide);
    return () => { document.removeEventListener("keydown", onKey); mq.removeEventListener("change", wide); };
  }, [close, onClose]);
  return (
    <>
      <motion.button
        type="button"
        tabIndex={-1}
        aria-label="Close more pages"
        onClick={close}
        className="fixed inset-0 z-[44] cursor-default bg-[rgba(10,16,20,.32)] backdrop-blur-[2px] lg:hidden"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <motion.div
        ref={ref}
        id="cb-more-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="More pages"
        className="cb-float cb-scroll fixed inset-x-3 bottom-[calc(max(12px,env(safe-area-inset-bottom))+68px)] z-[45] mx-auto max-h-[calc(100dvh-110px)] max-w-[380px] overflow-y-auto rounded-[24px] p-2 text-[var(--cb-text)] lg:hidden"
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98, transition: { duration: 0.16 } }}
        transition={{ duration: 0.35, ease: BACK }}
        style={{ transformOrigin: "bottom center" }}
      >
        <div className="flex items-center justify-between px-2.5 pb-0.5 pt-1">
          <p className="text-[15px] font-bold">More</p>
          <button type="button" onClick={close} aria-label="Close" className="cb-muted grid h-9 w-9 place-items-center rounded-full hover:bg-[var(--cb-well)] hover:text-[var(--cb-text)]">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {PHONE_MORE.map((g) => (
          <nav key={g.id} aria-labelledby={`cb-more-${g.id}`} className="mt-0.5">
            <p id={`cb-more-${g.id}`} className="cb-faint px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.06em]">{g.label}</p>
            <ul className="m-0 grid list-none gap-0.5 p-0">
              {g.items.map(({ id, sub }) => {
                const p = PAGES[id];
                const on = id === view;
                return (
                  <li key={id}>
                    <button
                      type="button"
                      data-sheet-item=""
                      aria-current={on ? "page" : undefined}
                      onClick={() => { onGo(id); close(); }}
                      className={`flex h-11 w-full items-center gap-3 rounded-[14px] pr-3 text-left text-[14.5px] font-semibold transition-colors ${sub ? "pl-9" : "pl-3"} ${on ? "bg-[var(--cb-pill)] text-[var(--cb-on-pill)]" : "hover:bg-[var(--cb-well)]"}`}
                    >
                      <p.icon size={sub ? 16 : 18} aria-hidden="true" className={on ? "" : "cb-muted"} />
                      {p.label}
                      {p.full ? <><Lock size={13} strokeWidth={2.2} aria-hidden="true" className="ml-auto opacity-55" /><span className="sr-only">, full template page</span></> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        ))}
      </motion.div>
    </>
  );
}
