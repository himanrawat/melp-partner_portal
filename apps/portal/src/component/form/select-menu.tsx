"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown } from "lucide-react";
import { useLocale } from "next-intl";
import { CALM } from "../../components/corbel/lib/motion";

export type SelectOption<T extends string> = Readonly<{ value: T; label: string }>;

export type SelectMenuProps<T extends string> = Readonly<{
  /** Id of the trigger; a `<label htmlFor>` pointing at it names the field. */
  id: string;
  options: readonly SelectOption<T>[];
  /** The chosen value, or "" for nothing chosen yet. */
  value: T | "";
  onChange: (value: T) => void;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  /** Submitted with the surrounding form under this name, like a native field. */
  name?: string;
  /** Announced as required (aria-required); the caller validates, as a button has no native required check. */
  required?: boolean;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
  /** Saving: the choice cannot change, but the control keeps focus (aria-disabled, not disabled). */
  busy?: boolean;
  /** `sm` for compact rows (team roles, dev previews). */
  size?: "md" | "sm";
  className?: string;
}>;

/** How long typed letters keep building one search, as in native selects. */
const TYPEAHEAD_MS = 500;
/** Options PageUp and PageDown move by, as in the WAI-ARIA select-only combobox example. */
const PAGE_STEP = 10;
/** Below this much room under the trigger, the list opens upwards. */
const MIN_ROOM_BELOW_PX = 280;

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** True for a key that types one character (key names such as "Enter" are longer), with no shortcut modifier. */
function isTypedCharacter(e: KeyboardEvent<HTMLButtonElement>): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  return [...graphemes.segment(e.key)].length === 1;
}

/**
 * The portal's dropdown (owner decision 2026-12-11: no native `<select>`).
 * Follows the WAI-ARIA "select-only combobox" pattern: a button with
 * role=combobox owns a listbox; focus stays on the button and the active
 * option is announced through aria-activedescendant.
 * Keys: Enter, Space, ↓ and ↑ open; ↑ ↓ Home End PageUp PageDown move;
 * letters jump (a repeated letter cycles through options starting with it);
 * Enter or Space chooses; Escape closes; Tab chooses the active option and
 * moves on. Leaving the list (focus or a press elsewhere) chooses the
 * option reached with the keys, as in the APG example, but not one the
 * pointer only passed over.
 */
export function SelectMenu<T extends string>({
  id,
  options,
  value,
  onChange,
  placeholder = "",
  name,
  required,
  invalid,
  describedBy,
  disabled,
  busy,
  size = "md",
  className = "",
}: SelectMenuProps<T>) {
  const locale = useLocale();
  const listId = useId();
  const optionId = (n: number) => `${listId}-opt-${n}`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [upwards, setUpwards] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const typed = useRef({ text: "", at: 0 });
  /** True when the active option was reached with the keyboard; only then does leaving the list choose it. */
  const keyed = useRef(false);
  /** Mirrors `open` for event handlers, so leaving the list is handled once. */
  const openRef = useRef(false);

  const selectedIndex = options.findIndex((o) => o.value === value);
  // findIndex gives -1 for "no value"; .at(-1) would wrongly pick the last option
  const selected = selectedIndex === -1 ? undefined : options[selectedIndex];

  const openList = (start: number) => {
    const rect = buttonRef.current?.getBoundingClientRect();
    setUpwards(
      rect !== undefined &&
        window.innerHeight - rect.bottom < MIN_ROOM_BELOW_PX &&
        rect.top > window.innerHeight - rect.bottom,
    );
    setActive(Math.min(Math.max(start, 0), options.length - 1));
    keyed.current = false;
    openRef.current = true;
    setOpen(true);
  };
  const close = () => {
    openRef.current = false;
    setOpen(false);
  };
  const choose = (n: number) => {
    const option = options.at(n);
    close();
    if (option && option.value !== value) onChange(option.value);
  };
  /** Focus or a press left the list: keep the option moved to with the keys (APG), but not one the pointer only passed over. */
  const leave = () => {
    if (!openRef.current) return;
    if (keyed.current) choose(active);
    else close();
  };
  /** Moves the active option with the keyboard. */
  const keyTo = (next: (n: number) => number) => {
    keyed.current = true;
    setActive(next);
  };

  // a press outside leaves the list (Safari does not focus buttons on click, so blur alone is not enough)
  const leaveRef = useRef(leave);
  useEffect(() => {
    leaveRef.current = leave;
  });
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) leaveRef.current();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  // keep the active option visible while moving through a long list
  useEffect(() => {
    if (open) document.getElementById(optionId(active))?.scrollIntoView({ block: "nearest" });
  });

  /**
   * Index of the option matching what was typed. A longer search keeps the
   * current option while it still matches; one letter, or the same letter
   * repeated, moves on to the next option starting with it.
   */
  const findTyped = (key: string, from: number): number => {
    const now = Date.now();
    const text = now - typed.current.at < TYPEAHEAD_MS ? typed.current.text + key : key;
    typed.current = { text, at: now };
    const repeated = [...graphemes.segment(text)].every((part) => part.segment === key);
    const needle = (repeated ? key : text).toLocaleLowerCase(locale);
    const start = repeated ? from + 1 : Math.max(from, 0);
    const order = [...options.keys()].map((k) => (start + k) % options.length);
    const hit = order.find((n) => options[n]?.label.toLocaleLowerCase(locale).startsWith(needle));
    return hit ?? -1;
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || busy || options.length === 0) return;
    const last = options.length - 1;
    if (!open) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        // opens at the chosen option, or the first when nothing is chosen (APG select-only combobox)
        openList(selectedIndex);
      } else if (e.key === "Home" || e.key === "End") {
        e.preventDefault();
        openList(e.key === "Home" ? 0 : last);
        keyed.current = true;
      } else if (isTypedCharacter(e)) {
        const hit = findTyped(e.key, selectedIndex);
        if (hit >= 0) {
          openList(hit);
          keyed.current = true;
        }
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        keyTo((n) => Math.min(n + 1, last));
        return;
      case "ArrowUp":
        e.preventDefault();
        if (e.altKey) choose(active);
        else keyTo((n) => Math.max(n - 1, 0));
        return;
      case "Home":
        e.preventDefault();
        keyTo(() => 0);
        return;
      case "End":
        e.preventDefault();
        keyTo(() => last);
        return;
      case "PageUp":
        e.preventDefault();
        keyTo((n) => Math.max(n - PAGE_STEP, 0));
        return;
      case "PageDown":
        e.preventDefault();
        keyTo((n) => Math.min(n + PAGE_STEP, last));
        return;
      case "Enter":
      case " ":
        e.preventDefault();
        choose(active);
        return;
      case "Escape":
        e.preventDefault();
        close();
        return;
      case "Tab":
        choose(active);
        return;
      default:
        if (isTypedCharacter(e)) {
          const hit = findTyped(e.key, active);
          if (hit >= 0) keyTo(() => hit);
        }
    }
  };

  const height = size === "sm" ? "h-9 text-[13px]" : "h-11";
  // an invalid field keeps its red edge and adds an outer ring when focused, so focus stays visible
  const ring = invalid
    ? "shadow-[inset_0_0_0_1.5px_var(--m-red-700)] focus-visible:shadow-[inset_0_0_0_1.5px_var(--m-red-700),0_0_0_2px_var(--m-ink)]"
    : "shadow-[inset_0_0_0_1px_var(--m-line-2)] focus-visible:shadow-[inset_0_0_0_1.5px_var(--m-ink)]";

  return (
    <div ref={boxRef} className={`relative min-w-0 ${className}`}>
      {name && <input type="hidden" name={name} value={value} />}
      <button
        ref={buttonRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        // the listbox exists only while open, so the reference is set only then
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? optionId(active) : undefined}
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        aria-busy={busy || undefined}
        aria-disabled={busy || undefined}
        disabled={disabled}
        onClick={() => {
          if (busy) return;
          if (open) close();
          else openList(selectedIndex);
        }}
        onBlur={(e) => {
          if (!boxRef.current?.contains(e.relatedTarget)) leave();
        }}
        onKeyDown={onKey}
        className={`flex w-full items-center justify-between gap-2 rounded-[14px] bg-(--m-glass-3) ps-3.5 pe-2.5 text-start font-medium transition-shadow outline-none disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-progress aria-disabled:opacity-60 ${height} ${ring}`}
      >
        <span className={`truncate ${selected ? "" : "m-faint"}`}>{selected?.label ?? placeholder}</span>
        <ChevronDown
          size={16}
          strokeWidth={1.8}
          aria-hidden="true"
          className={`flex-none transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            id={listId}
            role="listbox"
            aria-labelledby={id}
            initial={{ opacity: 0, y: upwards ? 4 : -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ duration: 0.22, ease: CALM }}
            className={`absolute inset-x-0 z-60 max-h-64 overflow-y-auto overscroll-contain rounded-2xl bg-(--m-float) p-1.5 shadow-[var(--m-shadow-pop),inset_0_0_0_1px_var(--m-line)] ${upwards ? "bottom-full mb-1.5 origin-bottom" : "top-full mt-1.5 origin-top"}`}
          >
            {options.map((option, n) => {
              // the committed value keeps its check mark; assistive technology hears the active option as selected, as in the APG example
              const isSelected = option.value === value;
              return (
                // options are chosen with the pointer here and with the keyboard on the combobox (aria-activedescendant)
                <li
                  key={option.value}
                  id={optionId(n)}
                  role="option"
                  aria-selected={n === active}
                  onPointerEnter={() => {
                    keyed.current = false;
                    setActive(n);
                  }}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => {
                    choose(n);
                    buttonRef.current?.focus();
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-[13.5px] ${n === active ? "bg-(--m-well)" : ""} ${isSelected ? "font-semibold" : "font-medium"}`}
                >
                  <span>{option.label}</span>
                  {isSelected && <Check size={15} strokeWidth={2} aria-hidden="true" className="flex-none" />}
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
