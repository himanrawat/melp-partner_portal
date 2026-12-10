"use client";

import { useEffect, useRef, type RefObject } from "react";
import { motion } from "motion/react";
import { Lock } from "lucide-react";
import { PAGES, TabId, View, tabOf } from "../data/navigation";
import { BACK } from "../lib/motion";

/* ── The top bar's More menu (lg+, under 1440px) ───────────────────────── */
export function MoreMenu({ items, view, onGo, onClose, triggerRef }: Readonly<{ items: readonly TabId[]; view: View; onGo: (v: View) => void; onClose: () => void; triggerRef: RefObject<HTMLElement | null> }>) {
  const ref = useRef<HTMLDivElement>(null);
  const current = tabOf(view);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { onClose(); triggerRef.current?.focus(); } };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !triggerRef.current?.contains(t)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, [onClose, triggerRef]);
  return (
    <motion.div
      ref={ref}
      id="cb-more-menu"
      className="cb-float absolute right-0 top-[calc(100%+10px)] z-50 w-[248px] rounded-[20px] p-1.5"
      initial={{ opacity: 0, y: -6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.14 } }}
      transition={{ duration: 0.3, ease: BACK }}
      style={{ transformOrigin: "top right" }}
    >
      <ul className="m-0 grid list-none gap-0.5 p-0">
        {items.map((id) => {
          const p = PAGES[id];
          const on = current === id;
          return (
            <li key={id}>
              <button
                type="button"
                aria-current={on ? "page" : undefined}
                onClick={() => { onGo(id); onClose(); }}
                className={`flex h-11 w-full items-center gap-3 rounded-[14px] px-3 text-left text-[14px] font-semibold transition-colors ${on ? "bg-[var(--cb-pill)] text-[var(--cb-on-pill)]" : "hover:bg-[var(--cb-well)]"}`}
              >
                <p.icon size={18} aria-hidden="true" className={on ? "" : "cb-muted"} />
                {p.label}
                {p.full ? <><Lock size={13} strokeWidth={2.2} aria-hidden="true" className="ml-auto opacity-55" /><span className="sr-only">, full template page</span></> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </motion.div>
  );
}
