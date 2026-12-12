"use client";

import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { PAGE_ICON } from "./icons";
import { HREF, type PageId } from "./nav";

/**
 * Corbel's dock is the primary navigation on every screen size. Account
 * settings and sign out remain in the person menu in the top bar, beside
 * notifications and the theme switch.
 */
export function Dock({ pages, current }: Readonly<{ pages: readonly PageId[]; current: PageId | null }>) {
  const t = useTranslations("Nav");
  const item = (id: PageId) => {
    const Icon = PAGE_ICON[id];
    return (
      <Link key={id} href={HREF[id]} aria-current={id === current ? "page" : undefined} aria-label={t(id)} className="m-dock-btn">
        <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
        <span className="m-tip" aria-hidden="true">
          {t(id)}
        </span>
      </Link>
    );
  };
  return (
    <div className="m-dock">
      <nav
        aria-label={t("label")}
        className="relative flex gap-1 rounded-full bg-(--m-dock) p-1.5 shadow-[0_20px_40px_-18px_rgba(34,32,32,.5),inset_0_0_0_1px_var(--m-dock-rim)] lg:flex-col lg:p-2"
      >
        {pages.map(item)}
      </nav>
    </div>
  );
}
