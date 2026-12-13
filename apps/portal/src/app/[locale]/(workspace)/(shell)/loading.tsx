import { useTranslations } from "next-intl";

/** A page loading inside the persistent frame: only the page area is a placeholder, with a spoken status. */
export default function PageLoading() {
  const t = useTranslations("Workspace");
  return (
    <div aria-busy="true">
      <output className="sr-only">{t("loading")}</output>
      <div aria-hidden="true" className="grid gap-4">
        <div className="m-skel h-11 w-56" />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="m-skel h-40 rounded-[22px]" />
          <div className="m-skel h-40 rounded-[22px]" />
        </div>
      </div>
    </div>
  );
}
