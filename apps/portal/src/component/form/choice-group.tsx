"use client";

export type ChoiceOption = Readonly<{ value: string; label: string }>;

type Props = Readonly<{
  /** Id of the first option, so validation can move focus into the group. */
  id: string;
  name: string;
  legend: string;
  options: readonly ChoiceOption[];
  value: string;
  /** Chips for short lists of short labels; cards for a few longer choices in two columns. */
  look: "chips" | "cards";
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}>;

const CHIP =
  "inline-flex h-10 cursor-pointer items-center rounded-full px-4 text-[13.5px] font-medium shadow-[inset_0_0_0_1px_var(--m-line-2)] transition-colors hover:bg-(--m-well) has-checked:bg-(--m-ink) has-checked:text-(--m-on-ink) has-checked:shadow-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--m-focus)";
const CARD =
  "flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 text-[14px] font-medium shadow-[inset_0_0_0_1px_var(--m-line-2)] transition-shadow hover:bg-(--m-well) has-checked:shadow-[inset_0_0_0_2px_var(--m-ink)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--m-focus)";
/** The card's radio mark: an empty ring, filled with Melp red once chosen. */
const DOT =
  "grid h-4.5 w-4.5 flex-none place-items-center rounded-full shadow-[inset_0_0_0_1.5px_var(--m-line-2)] group-has-checked:shadow-[inset_0_0_0_5px_var(--m-red)]";

/**
 * One choice from a short list, as native radio buttons styled as chips or
 * cards: arrow keys move between options and the group is announced with its
 * legend. Selection is shown by fill or border weight, never by colour alone.
 */
export function ChoiceGroup({
  id,
  name,
  legend,
  options,
  value,
  look,
  invalid,
  describedBy,
  disabled,
  onChange,
}: Props) {
  const invalidRing = invalid ? "rounded-2xl shadow-[0_0_0_1.5px_var(--m-red-700)] p-1.5 -m-1.5" : "";
  const layout = look === "cards" ? "grid gap-2 sm:grid-cols-2" : "flex flex-wrap gap-2";
  return (
    <fieldset
      aria-describedby={describedBy}
      aria-invalid={invalid ? true : undefined}
      disabled={disabled}
      className="grid min-w-0 gap-2"
    >
      <legend className="mb-2 text-[13px] font-semibold">{legend}</legend>
      <div className={`${layout} ${invalidRing}`}>
        {options.map((option, n) => (
          <label key={option.value} className={`group ${look === "cards" ? CARD : CHIP}`}>
            <input
              id={n === 0 ? id : undefined}
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {look === "cards" && <span aria-hidden="true" className={DOT} />}
            <span dir="auto">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
