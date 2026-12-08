"use client";

import { startTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "../../i18n/navigation";

/** Expected failure while the account API is unreachable. */
export function WorkspaceUnavailable({ reset }: { reset?: () => void }) {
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
      <section role="alert" className="m-pane grid max-w-md gap-3 p-8 text-center">
        <h1 className="text-[28px] font-bold tracking-[-0.03em]">{t("errorTitle")}</h1>
        <p className="m-muted">{t("errorBody")}</p>
        <button type="button" onClick={retry} className="m-btn m-btn-ink justify-self-center">
          {tCommon("retry")}
        </button>
      </section>
    </main>
  );
}
