"use client";

import { useLocale, useTranslations } from "next-intl";
import { sizeBounds } from "./application-fields";

/** Labels select options in the reader's language. */
export function useOptionLabel() {
  const t = useTranslations("Onboarding");
  const tTracks = useTranslations("Tracks");
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale);
  return (field: string, id: string): string => {
    if (field === "track") return tTracks(id);
    if (field === "companySize") {
      const bounds = sizeBounds(id);
      if (!bounds) return id;
      if (bounds.max === null) return t("sizeOrMore", { min: number.format(bounds.min) });
      return t("sizeRange", { min: number.format(bounds.min), max: number.format(bounds.max) });
    }
    return t(`option_${field}.${id}`);
  };
}
