"use client";

import { Blk, Bone, INK, VAL, hue } from "../sketch-kit";

export function IntegrationsSketch() {
  const show = (i: number) => {
    if (i < 3) return "flex";
    return i === 3 ? "hidden sm:flex" : "hidden xl:flex";
  };
  return (
    <div className="flex flex-1 flex-col gap-2.5">
      <Blk className="flex flex-wrap items-center gap-x-4 gap-y-3 p-3.5">
        <span className="grid gap-1.5">
          <Bone className={`h-5 w-14 ${VAL}`} />
          <Bone className="h-1.5 w-20" />
        </span>
        <span className="cb-well h-2 min-w-30 flex-1 overflow-hidden rounded-full">
          <span className="block h-full w-5/12 rounded-full bg-(--cb-c1)" />
        </span>
        <span className="flex">
          {[210, 160, 30, 181, 45].map((h, i) => (
            <span
              key={h}
              className="cb-thumb -ml-1.5 h-7 w-7 rounded-[9px] shadow-[0_0_0_2px_var(--cb-float)] first:ml-0"
              style={{ ...hue(h), zIndex: 5 - i }}
            />
          ))}
        </span>
      </Blk>
      <div className="flex gap-1.5 overflow-hidden">
        {[34, 70, 86, 70, 80, 72, 62].map((w, i) => (
          <span
            key={i}
            className={`h-7 flex-none rounded-full ${i === 0 ? INK : "bg-(--cb-glass-2) shadow-[inset_0_0_0_1px_var(--cb-line-2)]"} ${i > 3 ? "hidden md:block" : ""}`}
            style={{ width: w }}
          />
        ))}
      </div>
      <div className="grid flex-1 auto-rows-fr gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {[210, 160, 30, 140, 181, 350].map((h, i) => {
          const on = i === 0 || i === 1 || i === 4;
          return (
            <Blk key={h} className={`${show(i)} flex-col p-3.5`}>
              <span className="flex items-center gap-2.5">
                <span className="cb-thumb h-10 w-10 rounded-xl" style={hue(h)} />
                <span className="grid flex-1 gap-1.5">
                  <Bone className={`h-2.5 w-1/2 ${VAL}`} />
                  <Bone className="h-1.5 w-1/3" />
                </span>
                {on ? <span className="h-5 w-18 rounded-full bg-(--cb-up-soft)" /> : null}
              </span>
              <span className="mt-3 grid flex-1 content-start gap-1.5">
                <Bone className="h-2 w-full" />
                <Bone className="h-2 w-2/3" />
              </span>
              <span className="mt-3 flex items-center justify-between gap-2 border-t border-(--cb-line) pt-2.5">
                <Bone className="h-1.5 w-1/3" />
                <span
                  className={`h-8 w-20 rounded-full ${on ? "bg-(--cb-glass-2) shadow-[inset_0_0_0_1px_var(--cb-line-2)]" : INK}`}
                />
              </span>
            </Blk>
          );
        })}
      </div>
    </div>
  );
}
