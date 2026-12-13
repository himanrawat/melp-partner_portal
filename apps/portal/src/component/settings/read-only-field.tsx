import type { ReactNode } from "react";

/**
 * A labelled value the person can read but not change here, laid out like
 * the Corbel settings fields. Use inside a <dl>.
 */
export function ReadOnlyField({
  label,
  children,
  hint,
  ltr = false,
}: Readonly<{ label: string; children: ReactNode; hint?: string; ltr?: boolean }>) {
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <dt className="cb-muted text-[12.5px] font-semibold">{label}</dt>
      <dd
        className="cb-well flex min-h-10 min-w-0 items-center rounded-xl px-3.5 py-2 text-[14px] font-medium"
        dir={ltr ? "auto" : undefined}
      >
        <span className="min-w-0 truncate">{children}</span>
      </dd>
      {hint && <dd className="cb-faint text-[12px]">{hint}</dd>}
    </div>
  );
}
