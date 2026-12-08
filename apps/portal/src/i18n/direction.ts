/** Locales written right to left. */
const RTL = new Set(["ar"]);

/** The `dir` attribute for a locale. */
export function dirOf(locale: string): "rtl" | "ltr" {
  return RTL.has(locale) ? "rtl" : "ltr";
}
