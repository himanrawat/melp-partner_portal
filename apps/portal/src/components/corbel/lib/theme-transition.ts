import type { CorbelTheme } from "../types";

type ViewTransitionDocument = Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };

/**
 * Switches the theme with a circular wipe from `origin` where the browser
 * supports view transitions; otherwise (or with reduced motion) at once.
 */
export function switchThemeWithWipe(
  next: CorbelTheme,
  apply: (t: CorbelTheme) => void,
  origin: HTMLElement | null | undefined,
  reduce: boolean,
) {
  const doc = document as ViewTransitionDocument;
  if (!doc.startViewTransition || reduce || !origin) {
    apply(next);
    return;
  }
  const r = origin.getBoundingClientRect();
  const x = r.left + r.width / 2,
    y = r.top + r.height / 2;
  const end = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  doc
    .startViewTransition(() => apply(next))
    .ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
        { duration: 620, easing: "cubic-bezier(.65,0,.35,1)", pseudoElement: "::view-transition-new(root)" },
      );
    })
    .catch(() => {
      /* the wipe is decoration */
    });
}
