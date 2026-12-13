"use client";
import { useCallback, useEffect, useRef, type RefObject } from "react";
import { motion } from "motion/react";
import { Lock, X, type LucideIcon } from "lucide-react";
import { Link } from "../../../i18n/navigation";
import { BACK } from "../lib/motion";

export function MoreSheet({
  id,
  title,
  closeLabel,
  groups,
  onGo,
  onClose,
  triggerRef,
}: Readonly<{
  id: string;
  title: string;
  closeLabel: string;
  groups: readonly {
    id: string;
    label: string;
    items: readonly {
      id: string;
      label: string;
      icon: LucideIcon;
      href?: string;
      sub?: boolean;
      current?: boolean;
      locked?: boolean;
    }[];
  }[];
  onGo?: (id: string) => void;
  onClose: () => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
}>) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => {
    onClose();
    triggerRef.current?.focus();
  }, [onClose, triggerRef]);
  useEffect(() => {
    (
      ref.current?.querySelector<HTMLElement>("[aria-current=page]") ??
      ref.current?.querySelector<HTMLElement>("[data-sheet-item]")
    )?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab" || !ref.current) return;
      const elements = [...ref.current.querySelectorAll<HTMLElement>("a, button")];
      const first = elements[0],
        last = elements.at(-1);
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    const mq = window.matchMedia("(min-width: 1024px)");
    const wide = () => {
      if (mq.matches) onClose();
    };
    document.addEventListener("keydown", onKey);
    mq.addEventListener("change", wide);
    return () => {
      document.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", wide);
    };
  }, [close, onClose]);
  return (
    <>
      <motion.button
        type="button"
        tabIndex={-1}
        aria-label={closeLabel}
        onClick={close}
        className="fixed inset-0 z-44 cursor-default bg-[rgba(10,16,20,.32)] backdrop-blur-[2px] lg:hidden"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <motion.div
        ref={ref}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="cb-float cb-scroll fixed inset-x-3 bottom-[calc(max(12px,env(safe-area-inset-bottom))+68px)] z-45 mx-auto max-h-[calc(100dvh-110px)] max-w-95 overflow-y-auto rounded-3xl p-2 text-(--cb-text) lg:hidden"
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98, transition: { duration: 0.16 } }}
        transition={{ duration: 0.35, ease: BACK }}
        style={{ transformOrigin: "bottom center" }}
      >
        <div className="flex items-center justify-between px-2.5 pt-1 pb-0.5">
          <p className="text-[15px] font-bold">{title}</p>
          <button
            type="button"
            onClick={close}
            aria-label={closeLabel}
            className="cb-muted grid h-9 w-9 place-items-center rounded-full hover:bg-(--cb-well) hover:text-(--cb-text)"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {groups.map((group) => (
          <nav key={group.id} aria-labelledby={`${id}-${group.id}`} className="mt-0.5">
            <p
              id={`${id}-${group.id}`}
              className="cb-faint px-3 pt-2 pb-1 text-[11px] font-semibold tracking-[0.06em] uppercase"
            >
              {group.label}
            </p>
            <ul className="m-0 grid list-none gap-0.5 p-0">
              {group.items.map((item) => {
                const className = `flex h-11 w-full items-center gap-3 rounded-[14px] pe-3 text-start text-[14.5px] font-semibold transition-colors ${item.sub ? "ps-9" : "ps-3"} ${item.current ? "bg-(--cb-pill) text-(--cb-on-pill)" : "hover:bg-(--cb-well)"}`;
                const content = (
                  <>
                    <item.icon
                      size={item.sub ? 16 : 18}
                      aria-hidden="true"
                      className={item.current ? "" : "cb-muted"}
                    />
                    {item.label}
                    {item.locked && (
                      <Lock size={13} strokeWidth={2.2} aria-hidden="true" className="ms-auto opacity-55" />
                    )}
                  </>
                );
                return (
                  <li key={item.id}>
                    {item.href ? (
                      <Link
                        href={item.href}
                        data-sheet-item=""
                        aria-current={item.current ? "page" : undefined}
                        onClick={close}
                        className={className}
                      >
                        {content}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        data-sheet-item=""
                        aria-current={item.current ? "page" : undefined}
                        onClick={() => {
                          onGo?.(item.id);
                          close();
                        }}
                        className={className}
                      >
                        {content}
                      </button>
                    )}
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
