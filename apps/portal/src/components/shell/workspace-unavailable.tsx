"use client";

import { startTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "../../i18n/navigation";
import { Land } from "../corbel/components/land";
import { RetryButton } from "../../component/state/retry-button";
import { StatePanel } from "../../component/state/state-panel";

/** Expected failure while the account API is unreachable. */
export function WorkspaceUnavailable({ reset }: Readonly<{ reset?: () => void }>) {
  const t = useTranslations("Workspace");
  const tCommon = useTranslations("Common");
  const router = useRouter();
  const retry = () =>
    startTransition(() => {
      router.refresh();
      reset?.();
    });

  return (
    <main className="m grid min-h-dvh place-items-center p-6">
      <Land immediate role="alert" className="cb-pane w-full max-w-md p-8 max-sm:p-6">
        <StatePanel
          kind="loadFailed"
          headingLevel={1}
          title={t("errorTitle")}
          description={t("errorBody")}
          actions={<RetryButton label={tCommon("retry")} onRetry={retry} />}
        />
      </Land>
    </main>
  );
}
