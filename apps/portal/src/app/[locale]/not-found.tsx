import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { Land } from "../../components/corbel/components/land";
import { StatePanel } from "../../component/state/state-panel";

export default function NotFound() {
  const t = useTranslations("NotFound");
  const tCommon = useTranslations("Common");
  return (
    <main className="m grid min-h-dvh place-items-center p-6">
      <Land immediate className="cb-pane w-full max-w-md p-8 max-sm:p-6">
        <StatePanel
          kind="notFound"
          headingLevel={1}
          title={t("title")}
          description={t("body")}
          actions={
            <Link href="/home" className="m-btn m-btn-ink">
              {tCommon("goHome")}
            </Link>
          }
        />
      </Land>
    </main>
  );
}
