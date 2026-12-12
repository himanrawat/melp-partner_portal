import type { CorbelPalette, CorbelTheme } from "../components/corbel/types";

/*
 * The person's look on this device: light or dark, and one of the Corbel
 * template's colour palettes. Kept in cookies so the server renders the
 * chosen look straight away (no flash of the default before it applies).
 * Mono, the black-and-white palette, is Melp's brand default (shell.css).
 */

export const THEMES = ["light", "dark"] as const satisfies readonly CorbelTheme[];
export const PALETTES = ["mono", "pastel", "ocean", "sage"] as const satisfies readonly CorbelPalette[];
export type Theme = (typeof THEMES)[number];
export type Palette = (typeof PALETTES)[number];

export const DEFAULT_THEME: Theme = "light";
export const DEFAULT_PALETTE: Palette = "mono";

export const THEME_COOKIE = "melp-theme";
export const PALETTE_COOKIE = "melp-palette";
/** One year, in seconds: a device preference, renewed whenever it changes. */
const COOKIE_MAX_AGE = 31_536_000;

/** A cookie value, or the default when it is missing or unknown. */
export function themeFrom(value: string | undefined): Theme {
  return THEMES.find((t) => t === value) ?? DEFAULT_THEME;
}

export function paletteFrom(value: string | undefined): Palette {
  return PALETTES.find((p) => p === value) ?? DEFAULT_PALETTE;
}

/** The Set-Cookie text for one preference (client side, through document.cookie). */
export function preferenceCookie(name: typeof THEME_COOKIE | typeof PALETTE_COOKIE, value: Theme | Palette): string {
  return `${name}=${value}; path=/; max-age=${COOKIE_MAX_AGE}; samesite=lax`;
}
