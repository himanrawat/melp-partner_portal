import { getLocale } from "next-intl/server";
import { settingsHref } from "../../../../../components/shell/nav";
import { redirect } from "../../../../../i18n/navigation";

/** Onboarding moved into Settings (Partner setup tab); old links and bookmarks land there. */
export default async function OnboardingPage() {
  return redirect({ href: settingsHref("setup"), locale: await getLocale() });
}
