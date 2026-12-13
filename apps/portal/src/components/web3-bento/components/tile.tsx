import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../shared/cn";

/** The bento's card surface with an optional title row. */
export function Tile({
  title,
  action,
  className,
  style,
  children,
}: Readonly<{
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}>) {
  return (
    <section
      className={cn(
        "relative flex min-w-0 flex-col overflow-hidden rounded-[26px] border border-border bg-card p-5 text-card-foreground",
        className,
      )}
      style={style}
    >
      {(title || action) && (
        <header className="mb-4 flex items-center justify-between gap-3">
          {title && <h3 className="text-[13px] font-medium text-muted-foreground">{title}</h3>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

/** Small radio-style pill switch. */
export function Pills<T extends string>({
  value,
  options,
  onChange,
  label,
}: Readonly<{ value: T; options: readonly T[]; onChange: (v: T) => void; label: string }>) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full border border-border p-0.5">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={o === value}
          onClick={() => onChange(o)}
          className={cn(
            "rounded-full px-2.5 py-1 font-mono text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            o === value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o}
        </button>
      ))}
    </div>
  );
}
