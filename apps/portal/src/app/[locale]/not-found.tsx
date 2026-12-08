import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { Land } from "../../components/corbel/components/land";

export default function NotFound() {
  const t = useTranslations("NotFound");
  const tCommon = useTranslations("Common");
  return (
    <main className="m grid min-h-dvh place-items-center p-6">
      <Land immediate className="cb-pane grid max-w-md gap-3 p-8 text-center">
        <h1 className="text-[28px] font-bold tracking-[-0.03em]">{t("title")}</h1>
        <p className="m-muted">{t("body")}</p>
        <Link href="/home" className="m-btn m-btn-ink justify-self-center">
          {tCommon("goHome")}
        </Link>
      </Land>
    </main>
  );
}
