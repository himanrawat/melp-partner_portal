"use client";

import { useActionState, type ReactNode } from "react";
import type { ActionState } from "./actions";

type Props = Readonly<{
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  submit: string;
  /** Hidden ids the action needs. */
  hidden?: Readonly<Record<string, string>>;
  tone?: "primary" | "danger";
  children?: ReactNode;
}>;

/** A form posting to one staff API server action, with its result shown beside it. */
export function ActionForm({ action, submit, hidden = {}, tone = "primary", children }: Props) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="action">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <button type="submit" className={tone} disabled={pending}>
        {pending ? "…" : submit}
      </button>
      <span role="status" className={state?.ok === false ? "result error" : "result"}>
        {state?.message}
        {state?.secret && <code>{state.secret}</code>}
      </span>
    </form>
  );
}
