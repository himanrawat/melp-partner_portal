"use client";

import { Blk, Bone, INK, SkPills, Stars, VAL } from "../sketch-kit";

export function FeedbackSketch() {
  const status = ["var(--cb-primary-soft)", "var(--cb-warn-soft)", "var(--cb-up-soft)"];
  return (
    <div className="grid flex-1 gap-2.5 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <Blk className="flex flex-col gap-3 p-4">
        <Bone className={`h-3 w-1/3 ${VAL}`} />
        <div className="flex">
          <SkPills n={3} first={56} w={64} />
        </div>
        <Stars n={4} />
        <span className="h-9 rounded-xl bg-(--cb-well)" />
        <span className="cb-well flex min-h-24 flex-1 flex-col justify-between rounded-xl p-3">
          <span className="grid gap-2">
            <Bone className="h-2 w-4/5" />
            <Bone className="h-2 w-3/5" />
          </span>
          <Bone className="h-1.5 w-12 self-end" />
        </span>
        <div className="flex items-center gap-2">
          <span className="h-9 w-28 rounded-xl border-[1.5px] border-dashed border-(--cb-line-2)" />
          <span className={`ml-auto h-9 w-32 rounded-full ${INK}`} />
        </div>
      </Blk>
      <div className="grid auto-rows-fr gap-2.5">
        <Blk className="flex flex-col p-3.5">
          <Bone className={`h-2.5 w-1/3 ${VAL}`} />
          <div className="mt-2 grid flex-1 content-evenly gap-2">
            {[0, 1, 2].map((i) => (
              <span key={i} className="flex items-center gap-2.5 border-t border-(--cb-line) pt-2">
                <span className="cb-well h-7 w-7 flex-none rounded-full" />
                <span className="grid flex-1 gap-1.5">
                  <Bone className="h-2 w-4/5" />
                  <Bone className="h-1.5 w-2/5" />
                </span>
                <span className="h-5 w-14 rounded-full" style={{ background: status[i] }} />
              </span>
            ))}
          </div>
        </Blk>
        <Blk className="flex flex-col p-3.5">
          <Bone className={`h-2.5 w-1/3 ${VAL}`} />
          <div className="mt-2 grid flex-1 content-evenly gap-2">
            {[143, 128, 96, 71].map((v, i) => (
              <span key={v} className={`flex items-center gap-2.5 ${i > 2 ? "hidden sm:flex" : ""}`}>
                <span
                  className={`grid h-10 w-10 flex-none place-items-center rounded-[11px] ${i === 0 ? INK : "cb-well"}`}
                >
                  <span
                    className={`h-1.5 w-4 rounded-full ${i === 0 ? "bg-(--cb-on-pill) opacity-70" : "bg-(--cb-line-2)"}`}
                  />
                </span>
                <span className="grid flex-1 gap-1.5">
                  <Bone className="h-2 w-11/12" />
                  <Bone className="h-1.5 w-1/3" />
                </span>
              </span>
            ))}
          </div>
        </Blk>
      </div>
    </div>
  );
}
