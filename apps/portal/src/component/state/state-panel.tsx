import type { ReactNode } from "react";
import { StateIllustration, type IllustrationSize } from "./state-illustration";
import type { StateKind } from "./state-kind";

export type StatePanelProps = Readonly<{
  kind: StateKind;
  /** Translated heading: says what is (or is not) here. */
  title: ReactNode;
  /** Translated explanation: why, and what fills or fixes it. */
  description?: ReactNode;
  /** The one step forward, then at most one alternative. Pass buttons or links. */
  actions?: ReactNode;
  /** A quieter last line, such as the last refresh or a support reference. */
  detail?: ReactNode;
  /** Match the surrounding outline: 1 for a whole page, 2 for a page section, 3 inside a card. */
  headingLevel?: 1 | 2 | 3;
  /** stacked: centred column for cards and narrow panes. split: illustration beside the text for wide panes. */
  layout?: "stacked" | "split";
  /** compact: a smaller scene and type for cards, popovers and table bodies. */
  size?: IllustrationSize;
  /** Announce the state to screen readers when it replaces content in place (a failed refresh, a confirmation). */
  live?: boolean;
  headingId?: string;
  /**
   * The view moves focus to the heading when the state appears (returning from
   * a detail or a form). Adds tabIndex -1: focusable by script, not a tab stop.
   */
  focusableHeading?: boolean;
  className?: string;
}>;

const LAYOUT = {
  stacked: { root: "flex flex-col items-center text-center", text: "items-center", actions: "justify-center", art: "mx-auto" },
  split: { root: "grid items-center gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] sm:gap-10", text: "items-start text-start", actions: "justify-start", art: "" },
} as const;

const TYPE = {
  regular: { title: "text-[17px]", body: "text-[13px]" },
  compact: { title: "text-[14.5px]", body: "text-[12.5px]" },
} as const;

const HEADING = { 1: "h1", 2: "h2", 3: "h3" } as const;

/**
 * Empty, error, gated, pending and success states for any data view: an
 * explanatory illustration, a heading, a description and the step forward.
 * Copy comes from the caller's next-intl messages; colours from the active palette.
 * Read docs/STATES.md before adding a state or a new kind.
 */
export function StatePanel(props: StatePanelProps) {
  const { kind, title, description, actions, detail, headingLevel = 2, layout = "stacked", size = "regular", live = false, headingId, focusableHeading = false, className = "" } = props;
  const Heading = HEADING[headingLevel];
  const styles = LAYOUT[layout];
  const type = TYPE[size];
  return (
    <div role={live ? "status" : undefined} className={`gap-4 ${styles.root} ${className}`}>
      <StateIllustration kind={kind} size={size} className={styles.art} />
      <div className={`flex min-w-0 flex-col gap-2 ${styles.text}`}>
        <Heading id={headingId} tabIndex={focusableHeading ? -1 : undefined} className={`${type.title} font-semibold leading-snug tracking-[-0.015em]`}>{title}</Heading>
        {description ? <div className={`cb-muted grid max-w-md gap-2 ${type.body} leading-relaxed`}>{description}</div> : null}
        {actions ? <div className={`mt-2 flex flex-wrap items-center gap-2.5 ${styles.actions}`}>{actions}</div> : null}
        {detail ? <div className="cb-faint text-[12px]">{detail}</div> : null}
      </div>
    </div>
  );
}
