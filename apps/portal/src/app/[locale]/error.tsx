"use client";

import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { Land } from "../../components/corbel/components/land";

/** Last-resort boundary for anything under a locale outside the workspace. */
export default function LocaleError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("Error");
  const tCommon = useTranslations("Common");
  return (
    <main className="m grid min-h-dvh place-items-center p-6">
      <Land immediate role="alert" className="cb-pane grid max-w-md gap-3 p-8 text-center">
        <h1 className="text-[28px] font-bold tracking-[-0.03em]">{t("title")}</h1>
        <p className="m-muted">{t("body")}</p>
        <div className="flex justify-center gap-2">
          <button type="button" onClick={reset} className="m-btn m-btn-ink">
            {tCommon("retry")}
          </button>
          <Link href="/home" className="m-btn">
            {tCommon("goHome")}
          </Link>
        </div>
      </Land>
    </main>
  );
}
