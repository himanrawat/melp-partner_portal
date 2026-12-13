import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Inter } from "next/font/google";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { dirOf } from "../../i18n/direction";
import { routing } from "../../i18n/routing";
import { STYLE as CORBEL_CSS } from "../../components/corbel/styles";
import { PALETTE_COOKIE, THEME_COOKIE, paletteFrom, themeFrom } from "../../lib/appearance";
import "../globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return { title: { default: t("title"), template: `%s · ${t("title")}` }, description: t("description") };
}

/** The portal's root layout: sets the document language and direction for the locale, and the look saved on this device. */
export default async function LocaleLayout({
  children,
  params,
}: Readonly<{ children: React.ReactNode; params: Promise<{ locale: string }> }>) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const saved = await cookies();
  const theme = themeFrom(saved.get(THEME_COOKIE)?.value);
  const palette = paletteFrom(saved.get(PALETTE_COOKIE)?.value);
  return (
    <html lang={locale} dir={dirOf(locale)} className={inter.variable}>
      <body className="m cb min-h-dvh" data-palette={palette} data-theme={theme}>
        <style>{CORBEL_CSS}</style>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
