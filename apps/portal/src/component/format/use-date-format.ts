"use client";

import { useLocale } from "next-intl";
import { useMounted } from "../../components/shared/hooks";

/**
 * Dates are formatted in UTC on the server and on the first client render
 * (no time zone is configured for next-intl), then in the reader's own zone
 * once mounted, so the server and client markup always match.
 */
export function useDateFormat() {
  const locale = useLocale();
  const local = useMounted();
  const zone = local ? undefined : "UTC";
  return {
    day: (iso: string) =>
      new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: zone }).format(new Date(iso)),
    /** A calendar day with no time (YYYY-MM-DD), formatted in UTC so no reader's time zone moves it to the day before. */
    calendarDay: (day: string) =>
      new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`)),
    moment: (iso: string) =>
      new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: zone }).format(
        new Date(iso),
      ),
  };
}
