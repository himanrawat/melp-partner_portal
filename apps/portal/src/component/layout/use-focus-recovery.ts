"use client";

import { useEffect, useRef } from "react";

/**
 * Keeps keyboard focus inside the view when the focused element is removed by
 * a render: a loading heading replaced by the loaded record, or an action
 * button that the record's new state no longer offers. Focus then falls back
 * to `fallbackId` (the view's heading). Focus that the person moved to the
 * page background themselves is left alone, as the element they left is still
 * on the page. Call it after the view's own focus effect, so a heading that
 * view has chosen wins.
 */
export function useFocusRecovery(fallbackId: string): void {
  const lastFocused = useRef<Element | null>(null);
  useEffect(() => {
    const remember = (event: FocusEvent) => {
      lastFocused.current = event.target instanceof Element ? event.target : null;
    };
    document.addEventListener("focusin", remember);
    return () => document.removeEventListener("focusin", remember);
  }, []);
  useEffect(() => {
    const active = document.activeElement;
    if (active !== null && active !== document.body) return;
    if (lastFocused.current === null || lastFocused.current.isConnected) return;
    // forget the lost element, so a later click on the background is not undone
    lastFocused.current = null;
    document.getElementById(fallbackId)?.focus();
  });
}
