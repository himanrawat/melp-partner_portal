import { defineRouting } from "next-intl/routing";

/** The eight languages the Melp site ships in (PRODUCT.md §Accessibility & Inclusion). */
export const routing = defineRouting({
  locales: ["en", "ar", "de", "es", "fr", "hi", "pt", "vi"],
  defaultLocale: "en",
  localePrefix: "always",
});

export type Locale = (typeof routing.locales)[number];
