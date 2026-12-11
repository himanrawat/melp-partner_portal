import type { ReactNode } from "react";

type Props = {
  /** id of the visible heading that names the scrolled content */
  readonly labelledBy: string;
  readonly children: ReactNode;
};

/**
 * Horizontal scroll container for a wide table that may hold no focusable
 * content (axe `scrollable-region-focusable`, WCAG 2.1.1). On a narrow screen
 * the table scrolls sideways; keyboard users can only scroll a region they can
 * focus, so it is in the tab order, named by its heading — the documented
 * pattern for scrollable regions, not an element made to look interactive.
 * A group rather than a region: the section around it is already the
 * landmark with that name.
 * The outline is drawn inside so a parent's `overflow-hidden` does not clip it.
 */
export function ScrollRegion({ labelledBy, children }: Readonly<Props>) {
  return (
    <div
      role="group"
      aria-labelledby={labelledBy}
      tabIndex={0}
      className="cb-scroll overflow-x-auto focus-visible:-outline-offset-2"
    >
      {children}
    </div>
  );
}
