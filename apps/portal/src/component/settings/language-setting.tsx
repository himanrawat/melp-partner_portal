"use client";

import { useId, useTransition } from "react";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "../../i18n/navigation";
import { routing, type Locale } from "../../i18n/routing";
import { SelectMenu } from "../form/select-menu";

/** Upper-cases the first letter as the language itself would ("español" → "Español"), by grapheme. */
function capitalised(name: string, locale: Locale): string {
  const first =
    new Intl.Segmenter(locale, { granularity: "grapheme" }).segment(name)[Symbol.iterator]().next().value?.segment ??
    "";
  return first.toLocaleUpperCase(locale) + name.slice(first.length);
}

/** Each language named in itself (an autonym), so a reader can find theirs whatever the page is in. */
const OPTIONS = routing.locales.map((locale) => ({
  value: locale,
  label: capitalised(new Intl.DisplayNames([locale], { type: "language" }).of(locale) ?? locale, locale),
}));

/**
 * The portal's language: reopens the same page, with its query, in the chosen
 * locale. next-intl remembers the choice on this device. Sits in a card's
 * header, whose title names it; the label is for assistive technology.
 */
export function LanguageSetting() {
  const t = useTranslations("Settings");
  const current = useLocale();
  const locale: Locale = hasLocale(routing.locales, current) ? current : routing.defaultLocale;
  const router = useRouter();
  const pathname = usePathname();
  const [busy, startTransition] = useTransition();
  const id = useId();
  const hint = `${id}-hint`;

  const choose = (next: Locale) => {
    if (next === locale) return;
    startTransition(() => router.replace(`${pathname}${window.location.search}`, { locale: next }));
  };

  return (
    <div className="grid w-full gap-1.5 sm:w-60">
      <label htmlFor={id} className="sr-only">
        {t("language")}
      </label>
      <SelectMenu<Locale> id={id} options={OPTIONS} value={locale} onChange={choose} busy={busy} describedBy={hint} />
      <small id={hint} className="cb-faint text-[12px]">
        {t("languageBody")}
      </small>
    </div>
  );
}
