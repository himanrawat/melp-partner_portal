"use client";

import { type KeyboardEvent as ReactKeyboardEvent } from "react";
import { EXPO } from "../lib/motion";

/** The id of a tab in a Segmented that controls `panelId`, for the panel's aria-labelledby. */
export function segmentTabId(panelId: string, id: string): string {
  return `${panelId}-tab-${id}`;
}

/**
 * Equal-column segmented control: the pill only ever moves on x. With `tabs`
 * it is a tab list; give `panelId` too, and render the element with that id
 * as role="tabpanel" labelled by segmentTabId(panelId, value): every tab
 * controls that one panel, and the selected tab names it.
 */
export function Segmented<T extends string>({
  items,
  value,
  onChange,
  label,
  small = false,
  tabs = false,
  panelId,
  counts,
}: Readonly<{
  items: readonly { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  small?: boolean;
  tabs?: boolean;
  panelId?: string;
  counts?: Partial<Record<T, number>>;
}>) {
  const i = Math.max(
    0,
    items.findIndex((x) => x.id === value),
  );
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    // In right-to-left text the next item is to the left.
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const forward = (e.key === "ArrowRight") !== rtl;
    const n = (i + (forward ? 1 : items.length - 1)) % items.length;
    const next = items[n];
    if (!next) return;
    onChange(next.id);
    const btn = e.currentTarget.querySelectorAll("button")[n];
    btn?.focus();
  };
  return (
    <div
      role={tabs ? "tablist" : "group"}
      aria-label={label}
      onKeyDown={onKey}
      className="cb-well relative inline-grid auto-cols-fr grid-flow-col rounded-full p-0.75"
    >
      {/* The pill starts at the logical start and moves toward the end, so it follows the selected item in right-to-left text too. */}
      <span
        className="pointer-events-none absolute inset-y-0.75 inset-s-0.75 [--seg-dir:1] rtl:[--seg-dir:-1]"
        style={{ width: `calc((100% - 6px) / ${items.length})` }}
        aria-hidden="true"
      >
        <span
          className="block h-full rounded-full bg-(--cb-glass-3) shadow-[0_2px_8px_rgba(20,40,56,.1)] transition-transform duration-500 motion-reduce:transition-none [.cb[data-theme=dark]_&]:bg-white/15"
          style={{
            transform: `translateX(calc(${i * 100}% * var(--seg-dir)))`,
            transitionTimingFunction: `cubic-bezier(${EXPO.join(",")})`,
          }}
        />
      </span>
      {items.map((it) => {
        const on = it.id === value;
        const n = counts?.[it.id];
        return (
          <button
            key={it.id}
            type="button"
            id={tabs && panelId ? segmentTabId(panelId, it.id) : undefined}
            aria-controls={tabs && panelId ? panelId : undefined}
            role={tabs ? "tab" : undefined}
            aria-selected={tabs ? on : undefined}
            aria-pressed={tabs ? undefined : on}
            tabIndex={tabs && !on ? -1 : 0}
            onClick={() => onChange(it.id)}
            className={`relative z-1 inline-flex items-center justify-center gap-1.5 rounded-full font-semibold whitespace-nowrap transition-colors ${small ? "h-7 px-2.75 text-xs" : "h-8 px-3.5 text-[12.5px]"} ${on ? "" : "cb-muted hover:text-(--cb-text)"}`}
          >
            {it.label}
            {n !== undefined && (
              <span
                className={`min-w-5 rounded-full px-1.5 text-center text-[11px] leading-4.5 font-semibold transition-colors ${on ? "bg-(--cb-primary-soft) text-(--cb-primary-ink)" : "cb-well cb-faint"}`}
              >
                {n}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
