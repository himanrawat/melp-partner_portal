import { useTranslations } from "next-intl";

/** Account and role resolution: a shell-shaped placeholder with a spoken status. */
export default function WorkspaceLoading() {
  const t = useTranslations("Workspace");
  return (
    <div className="m min-h-dvh" aria-busy="true">
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <div aria-hidden="true" className="mx-auto max-w-[100rem]">
        <div className="flex items-center gap-3 px-4 pt-4 sm:px-6 lg:pe-7 lg:ps-[104px] lg:pt-[22px]">
          <div className="m-skel h-10 w-10 rounded-[12px]" />
          <div className="grid gap-1.5">
            <div className="m-skel h-4 w-40" />
            <div className="m-skel h-3 w-20" />
          </div>
          <div className="m-skel ms-auto h-10 w-10 rounded-full" />
        </div>
        <div className="grid gap-4 px-4 pt-8 sm:px-6 lg:pe-7 lg:ps-[104px]">
          <div className="m-skel h-11 w-56" />
          <div className="grid gap-4 md:grid-cols-2">
            <div className="m-skel h-40 rounded-[22px]" />
            <div className="m-skel h-40 rounded-[22px]" />
          </div>
        </div>
      </div>
    </div>
  );
}
