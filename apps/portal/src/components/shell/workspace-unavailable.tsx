"use client";

import { startTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "../../i18n/navigation";
import { Land } from "../corbel/components/land";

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
      <Land immediate role="alert" className="cb-pane grid max-w-md gap-3 p-8 text-center">
        <h1 className="text-[28px] font-bold tracking-[-0.03em]">{t("errorTitle")}</h1>
        <p className="m-muted">{t("errorBody")}</p>
        <button type="button" onClick={retry} className="m-btn m-btn-ink justify-self-center">
          {tCommon("retry")}
        </button>
      </Land>
    </main>
  );
}
