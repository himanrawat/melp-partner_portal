"use client";

import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { PAGE_ICON } from "./icons";
import { HREF, type PageId } from "./nav";
import { useSignOut } from "./sign-out-button";

/**
 * Corbel's dock. From lg up it is a dark pill at the start edge holding the
 * tools, Settings and Sign out (pages are the top bar's tabs); below lg it is
 * a bar at the bottom holding every page and Settings, since the tabs are
 * hidden there (Sign out stays in the person menu).
 */
export function Dock({ pages, current }: { pages: PageId[]; current: PageId | null }) {
  const t = useTranslations("Nav");
  const tCommon = useTranslations("Common");
  const [signOut, signingOut] = useSignOut();
  const item = (id: PageId, className = "") => {
    const Icon = PAGE_ICON[id];
    return (
      <Link key={id} href={HREF[id]} aria-current={id === current ? "page" : undefined} aria-label={t(id)} className={`m-dock-btn ${className}`}>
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
        aria-label={t("tools")}
        className="relative flex gap-1 rounded-full bg-[var(--m-ink)] p-1.5 shadow-[0_20px_40px_-18px_rgba(34,32,32,.5)] lg:flex-col lg:p-2"
      >
        {pages.map((id) => item(id, "lg:hidden"))}
        {pages.length > 0 && <span className="mx-1 my-2.5 w-px bg-white/15 lg:hidden" aria-hidden="true" />}
        {item("settings")}
        <button type="button" onClick={signOut} disabled={signingOut} aria-label={tCommon("signOut")} className="m-dock-btn max-lg:hidden">
          <LogOut size={18} strokeWidth={1.6} aria-hidden="true" className="rtl:-scale-x-100" />
          <span className="m-tip" aria-hidden="true">
            {tCommon("signOut")}
          </span>
        </button>
      </nav>
    </div>
  );
}
