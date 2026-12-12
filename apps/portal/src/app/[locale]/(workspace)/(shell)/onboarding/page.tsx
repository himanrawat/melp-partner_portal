import { getLocale } from "next-intl/server";
import { HREF } from "../../../../../components/shell/nav";
import { redirect } from "../../../../../i18n/navigation";

/**
 * Onboarding happens in the modal that opens over the workspace (ADR 0013);
 * old links and bookmarks land on Home, which opens it when anything is left.
 */
export default async function OnboardingPage() {
  return redirect({ href: HREF.home, locale: await getLocale() });
}
