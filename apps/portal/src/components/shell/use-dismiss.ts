"use client";

import { useEffect, type RefObject } from "react";

/**
 * A disclosure popover: on open, focuses its first `[data-menu-item]`; closes
 * on Escape (returning focus to the trigger) or on a pointer press outside
 * `boxRef`.
 */
export function useDismiss(
  open: boolean,
  close: () => void,
  boxRef: RefObject<HTMLElement | null>,
  triggerRef: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    if (!open) return;
    boxRef.current?.querySelector<HTMLElement>("[data-menu-item]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      close();
      triggerRef.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, close, boxRef, triggerRef]);
}
