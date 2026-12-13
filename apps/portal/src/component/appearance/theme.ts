"use client";

import { useSyncExternalStore } from "react";
import {
  PALETTE_COOKIE,
  THEME_COOKIE,
  preferenceCookie,
  themeFrom,
  type Palette,
  type Theme,
} from "../../lib/appearance";

/*
 * The look on this page, shared by every control that changes it (Settings'
 * Appearance card, the theme switch in the navigation). The body's
 * data-theme / data-palette attributes are the single source: the server
 * sets them from the cookies, and these setters change both at once.
 */

/** Sets the theme on the page at once and remembers it on this device (the server reads it on the next load). */
export function applyTheme(theme: Theme) {
  document.body.dataset.theme = theme;
  document.cookie = preferenceCookie(THEME_COOKIE, theme);
}

export function applyPalette(palette: Palette) {
  document.body.dataset.palette = palette;
  document.cookie = preferenceCookie(PALETTE_COOKIE, palette);
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.body, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/**
 * The current theme, kept in step with any control that changes it.
 * `initial` is what the server rendered (from the cookie), so hydration matches.
 */
export function useTheme(initial: Theme): Theme {
  return useSyncExternalStore(
    subscribe,
    () => themeFrom(document.body.dataset.theme),
    () => initial,
  );
}
