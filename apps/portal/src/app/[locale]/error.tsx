"use client";

import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { Land } from "../../components/corbel/components/land";
import { RetryButton } from "../../component/state/retry-button";
import { StatePanel } from "../../component/state/state-panel";

/** Last-resort boundary for anything under a locale outside the workspace. */
export default function LocaleError({ reset }: Readonly<{ reset: () => void }>) {
  const t = useTranslations("Error");
  const tCommon = useTranslations("Common");
  return (
    <main className="m grid min-h-dvh place-items-center p-6">
      <Land immediate role="alert" className="cb-pane w-full max-w-md p-8 max-sm:p-6">
        <StatePanel
          kind="loadFailed"
          headingLevel={1}
          title={t("title")}
          description={t("body")}
          actions={
            <>
              <RetryButton label={tCommon("retry")} onRetry={reset} />
              <Link href="/home" className="m-btn">
                {tCommon("goHome")}
              </Link>
            </>
          }
        />
      </Land>
    </main>
  );
}
