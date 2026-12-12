"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { PAGE_ICON } from "./icons";
import { HREF, type PageId } from "./nav";

/** Width of the fade that marks hidden buttons at a scrolled edge (below lg). */
const FADE = "28px";

/**
 * Corbel's dock is the primary navigation on every screen size. Account
 * settings, Support and sign out remain in the person menu in the top bar,
 * beside notifications and the theme switch.
 *
 * Below lg the dock is a bar at the bottom. When a role has more pages than
 * fit the screen, the bar scrolls sideways instead of running off the edge
 * (WCAG 1.4.10): buttons keep their 44px touch size, an edge fades where
 * buttons are hidden, and the current page is scrolled into view.
 */
export function Dock({ pages, current }: Readonly<{ pages: readonly PageId[]; current: PageId | null }>) {
  const t = useTranslations("Nav");
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    /* fade the physical edge that hides buttons; scrollLeft runs 0 → negative in right-to-left */
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      const pos = Math.abs(el.scrollLeft);
      const startHidden = pos > 1;
      const endHidden = pos < max - 1;
      const ltr = getComputedStyle(el).direction !== "rtl";
      el.style.setProperty("--dock-fade-l", (ltr ? startHidden : endHidden) ? FADE : "0px");
      el.style.setProperty("--dock-fade-r", (ltr ? endHidden : startHidden) ? FADE : "0px");
    };
    /* a button only partly in view (under the fade) is brought fully in: browsers leave a partly visible focus target where it is */
    const reveal = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement) event.target.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    update();
    el.addEventListener("focusin", reveal);
    el.addEventListener("scroll", update, { passive: true });
    const resize = new ResizeObserver(update);
    resize.observe(el);
    return () => {
      el.removeEventListener("focusin", reveal);
      el.removeEventListener("scroll", update);
      resize.disconnect();
    };
  }, []);

  /* bring the current page into view when it changes, not on every render (that would undo a scroll or a focused button) */
  useEffect(() => {
    track.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [current]);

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
        className="relative max-w-full rounded-full bg-(--m-dock) shadow-[0_20px_40px_-18px_rgba(34,32,32,.5),inset_0_0_0_1px_var(--m-dock-rim)]"
      >
        <div ref={track} className="m-dock-track">
          {pages.map(item)}
        </div>
      </nav>
    </div>
  );
}
