"use client";

import { Blk, Bone, HUES, INK, SkSearch, SkStats, VAL, hue } from "../sketch-kit";

const METER_COLORS: Readonly<Partial<Record<number, string>>> = {
  1: "var(--cb-c5)",
  3: "var(--cb-c4)",
  7: "var(--cb-c4)",
};

export function ProductsSketch() {
  const show = (i: number) => {
    if (i < 4) return "flex";
    return i < 6 ? "hidden sm:flex" : "hidden 2xl:flex";
  };
  return (
    <div className="flex flex-1 flex-col gap-2.5">
      <SkStats meter />
      <div className="flex items-center gap-2">
        <SkSearch className="w-full max-w-55" />
        <span className="hidden h-9 w-24 rounded-full bg-(--cb-glass-2) shadow-[inset_0_0_0_1px_var(--cb-line-2)] sm:block" />
        <span className="hidden h-9 w-24 rounded-full bg-(--cb-glass-2) shadow-[inset_0_0_0_1px_var(--cb-line-2)] md:block" />
        <span className="ml-auto flex gap-1 rounded-full bg-(--cb-well) p-1">
          <span className={`h-7 w-8 rounded-full ${INK}`} />
          <span className="h-7 w-8 rounded-full" />
        </span>
      </div>
      <div className="grid flex-1 auto-rows-fr grid-cols-2 gap-2.5 sm:grid-cols-3 2xl:grid-cols-4">
        {HUES.map((h, i) => (
          <Blk key={h} className={`${show(i)} flex-col p-2.5`}>
            <span className="cb-thumb min-h-13 w-full flex-1 rounded-xl" style={hue(h)} />
            <Bone className="mt-2.5 h-2.5 w-3/4" />
            <span className="mt-2 flex items-center justify-between gap-2">
              <Bone className={`h-2.5 w-1/3 ${VAL}`} />
              <Bone className="h-2 w-1/4" />
            </span>
            <span className="cb-well mt-2.5 h-1.5 overflow-hidden rounded-full">
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${[78, 34, 92, 12, 60, 46, 84, 25][i]}%`,
                  background: METER_COLORS[i] ?? "var(--cb-c3)",
                }}
              />
            </span>
          </Blk>
        ))}
      </div>
    </div>
  );
}
