"use client";
import { useEffect, useRef, type RefObject } from "react";
import { motion } from "motion/react";
import { Lock, type LucideIcon } from "lucide-react";
import { Link } from "../../../i18n/navigation";
import { BACK } from "../lib/motion";

export function MoreMenu({
  items,
  current,
  onGo,
  onClose,
  triggerRef,
}: Readonly<{
  items: readonly { id: string; label: string; icon: LucideIcon; href?: string; locked?: boolean }[];
  current: string | null;
  onGo?: (id: string) => void;
  onClose: () => void;
  triggerRef: RefObject<HTMLElement | null>;
}>) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("a, button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        triggerRef.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!ref.current?.contains(target) && !triggerRef.current?.contains(target)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [onClose, triggerRef]);
  return (
    <motion.div
      ref={ref}
      id="cb-more-menu"
      className="cb-float absolute end-0 top-[calc(100%+10px)] z-50 w-62 origin-top-right rounded-[20px] p-1.5 rtl:origin-top-left"
      initial={{ opacity: 0, y: -6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.14 } }}
      transition={{ duration: 0.3, ease: BACK }}
    >
      <ul className="m-0 grid list-none gap-0.5 p-0">
        {items.map((item) => {
          const on = current === item.id;
          const className = `flex h-11 w-full items-center gap-3 rounded-[14px] px-3 text-start text-[14px] font-semibold transition-colors ${on ? "bg-(--cb-pill) text-(--cb-on-pill)" : "hover:bg-(--cb-well)"}`;
          const content = (
            <>
              <item.icon size={18} aria-hidden="true" className={on ? "" : "cb-muted"} />
              {item.label}
              {item.locked && <Lock size={13} strokeWidth={2.2} aria-hidden="true" className="ms-auto opacity-55" />}
            </>
          );
          return (
            <li key={item.id}>
              {item.href ? (
                <Link href={item.href} aria-current={on ? "page" : undefined} onClick={onClose} className={className}>
                  {content}
                </Link>
              ) : (
                <button
                  type="button"
                  aria-current={on ? "page" : undefined}
                  onClick={() => {
                    onGo?.(item.id);
                    onClose();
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
    </motion.div>
  );
}
