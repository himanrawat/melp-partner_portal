"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, CircleAlert } from "lucide-react";
import { CALM } from "../corbel/lib/motion";

type Tone = "done" | "error";
type Toast = { id: number; text: string; tone: Tone };

const ToastContext = createContext<(text: string, tone?: Tone) => void>(() => {});

/** Short confirmations above the dock (Corbel's toasts); up to three, each for 4 s. */
export function ToastProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toast = useCallback((text: string, tone: Tone = "done") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);
  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-3 bottom-23 z-90 grid justify-items-center gap-2 lg:bottom-4.5"
        role="status"
        aria-live="polite"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              className="pointer-events-auto flex max-w-[min(420px,calc(100vw-36px))] items-center gap-2.5 rounded-full bg-(--m-ink) py-2.5 ps-2.5 pe-4 text-[13.5px] font-semibold text-(--m-on-ink) shadow-(--m-shadow-pop)"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.2 } }}
              transition={{ duration: 0.45, ease: CALM }}
            >
              <span className="grid h-6.5 w-6.5 flex-none place-items-center rounded-full bg-(--m-on-ink) text-(--m-ink)">
                {t.tone === "error" ? (
                  <CircleAlert size={15} strokeWidth={2.2} aria-hidden="true" />
                ) : (
                  <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                )}
              </span>
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
