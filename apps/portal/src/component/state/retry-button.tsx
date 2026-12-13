import { RotateCw } from "lucide-react";

type RetryButtonProps = Readonly<{
  /** Translated label, usually Common.retry. */
  label: string;
  onRetry: () => void;
  /** A read is on its way: the button stays focusable (aria-disabled) and ignores repeat presses. */
  busy?: boolean;
  /** Shown instead of the label while busy. */
  busyLabel?: string;
}>;

/** The step forward from a failed read, used as a StatePanel action. */
export function RetryButton({ label, onRetry, busy = false, busyLabel }: RetryButtonProps) {
  const text = busy && busyLabel ? busyLabel : label;
  return (
    <button
      type="button"
      className="m-btn m-btn-ink aria-disabled:cursor-progress aria-disabled:opacity-60"
      aria-disabled={busy || undefined}
      aria-busy={busy || undefined}
      onClick={() => {
        if (!busy) onRetry();
      }}
    >
      <RotateCw size={14} aria-hidden="true" />
      {text}
    </button>
  );
}
