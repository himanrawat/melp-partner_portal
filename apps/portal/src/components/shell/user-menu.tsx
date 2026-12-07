"use client";

import { useCallback, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Settings } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { CALM } from "./motion";
import { SignOutButton } from "./sign-out-button";
import { useDismiss } from "./use-dismiss";

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

/** The signed-in person: initials that open a menu with their details, Settings and Sign out. */
export function UserMenu({ name, email, showSettings = true }: { name: string; email: string; showSettings?: boolean }) {
  const t = useTranslations("UserMenu");
  const tNav = useTranslations("Nav");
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
        aria-expanded={open}
        aria-controls={open ? "m-user-menu" : undefined}
        className="m-av h-10 w-10 text-[13px] transition-transform hover:scale-[1.04]"
      >
        <span aria-hidden="true">{initialsOf(name) || "?"}</span>
        <span className="sr-only">{t("label", { name })}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            id="m-user-menu"
            role="group"
            aria-label={t("label", { name })}
            className="m-menu m-float end-0"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.14 } }}
            transition={{ duration: 0.3, ease: CALM }}
          >
            <div className="grid px-3 pb-2 pt-1.5 leading-[1.3]">
              <b className="truncate">{name}</b>
              <span className="m-muted truncate text-[13px]" dir="auto">
                {email}
              </span>
            </div>
            {showSettings && (
              <Link href="/settings" data-menu-item="" className="m-menu-item" onClick={close}>
                <Settings size={16} strokeWidth={1.6} aria-hidden="true" />
                {tNav("settings")}
              </Link>
            )}
            <SignOutButton className="m-menu-item" onDone={close} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
