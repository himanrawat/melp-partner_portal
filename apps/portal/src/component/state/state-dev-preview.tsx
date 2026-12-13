"use client";

import { useState } from "react";
import { STYLE } from "../../components/corbel/styles";
import { PALETTES, THEMES, type Palette, type Theme } from "../../lib/appearance";
import { STATE_PREVIEW, type StatePreviewCopy } from "./fixtures/states";
import { StatePanel } from "./state-panel";

/*
 * Development preview: every StatePanel state in every palette and theme.
 * Mounted only by the dev-only /templates/states route.
 */

const BUTTON: Readonly<Record<StatePreviewCopy["tone"], string>> = {
  red: "m-btn m-btn-primary",
  ink: "m-btn m-btn-ink",
  quiet: "m-btn",
};

const SPLIT_SAMPLE = STATE_PREVIEW.find((copy) => copy.kind === "empty");

function Actions({ copy }: Readonly<{ copy: StatePreviewCopy }>) {
  return (
    <>
      <button type="button" className={BUTTON[copy.tone]}>
        {copy.primary}
      </button>
      {copy.secondary ? (
        <button type="button" className="m-btn m-btn-quiet">
          {copy.secondary}
        </button>
      ) : null}
    </>
  );
}

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: Readonly<{ label: string; options: readonly T[]; value: T; onChange: (v: T) => void }>) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-full bg-(--cb-well) p-1">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
          className={`h-9 rounded-full px-3.5 text-[13px] font-medium capitalize ${option === value ? "bg-(--cb-surface) shadow-[inset_0_0_0_1px_var(--cb-line)]" : "cb-muted"}`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

export function StateDevPreview() {
  const [palette, setPalette] = useState<Palette>("mono");
  const [theme, setTheme] = useState<Theme>("light");
  return (
    <div data-theme={theme} data-palette={palette} className="m cb min-h-dvh px-6 py-10 sm:px-10">
      <style>{STYLE}</style>
      <header className="mx-auto mb-8 flex max-w-6xl flex-wrap items-end justify-between gap-4">
        <div>
          <p className="cb-faint text-xs font-bold tracking-[0.16em] uppercase">component/state · dev preview</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em]">StatePanel</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Segmented label="Palette" options={PALETTES} value={palette} onChange={setPalette} />
          <Segmented label="Theme" options={THEMES} value={theme} onChange={setTheme} />
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STATE_PREVIEW.map((copy) => (
          <section key={copy.kind} aria-label={copy.label} className="cb-pane flex flex-col gap-3 p-5">
            <p className="cb-faint text-[11px] font-bold tracking-[0.14em] uppercase">{copy.label}</p>
            <StatePanel
              kind={copy.kind}
              title={copy.title}
              description={copy.description}
              detail={copy.detail}
              actions={<Actions copy={copy} />}
            />
          </section>
        ))}
      </div>
      <h2 className="mx-auto mt-10 mb-4 max-w-6xl text-lg font-semibold">Split layout, for wide panes</h2>
      {SPLIT_SAMPLE ? (
        <div className="cb-pane mx-auto max-w-6xl p-8">
          <StatePanel
            kind={SPLIT_SAMPLE.kind}
            headingLevel={3}
            title={SPLIT_SAMPLE.title}
            description={SPLIT_SAMPLE.description}
            actions={<Actions copy={SPLIT_SAMPLE} />}
          />
        </div>
      ) : null}
    </div>
  );
}
