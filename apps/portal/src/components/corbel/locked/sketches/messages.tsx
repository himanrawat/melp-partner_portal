"use client";

import { Blk, Bone, INK, SkPills, VAL, hue } from "../sketch-kit";

const OUTGOING_BUBBLE = `self-end ${INK} opacity-85`;

export function MessagesSketch() {
  return (
    <div className="grid flex-1 gap-2.5 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.5fr)] xl:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,0.9fr)]">
      <Blk className="flex flex-col p-2.5">
        <div className="flex items-center justify-between px-1">
          <Bone className={`h-3 w-14 ${VAL}`} />
          <span className="h-7 w-7 rounded-full bg-(--cb-well)" />
        </div>
        <div className="mt-2.5 flex">
          <SkPills n={3} first={34} w={50} />
        </div>
        <div className="mt-2 grid flex-1 content-evenly gap-1">
          {[206, 162, 12, 181, 330, 45].map((h, i) => (
            <span
              key={h}
              className={`flex items-center gap-2.5 rounded-xl p-2 ${i === 0 ? "bg-(--cb-primary-soft)" : ""} ${i > 4 ? "hidden sm:flex" : ""}`}
            >
              <span className="cb-av h-8 w-8" style={hue(h)} />
              <span className="grid flex-1 gap-1.5">
                <Bone className={`h-2 w-1/2 ${i < 2 ? VAL : ""}`} />
                <Bone className="h-1.5 w-4/5" />
              </span>
              {i < 2 ? (
                <span className="h-2 w-2 flex-none rounded-full bg-(--cb-primary)" />
              ) : (
                <Bone className="h-1.5 w-5" />
              )}
            </span>
          ))}
        </div>
      </Blk>
      <Blk className="hidden flex-col p-3 sm:flex">
        <div className="flex items-center gap-2.5 border-b border-(--cb-line) pb-2.5">
          <span className="cb-av h-9 w-9" style={hue(206)} />
          <span className="grid flex-1 gap-1.5">
            <Bone className={`h-2.5 w-1/3 ${VAL}`} />
            <Bone className="h-1.5 w-1/4" />
          </span>
          <span className="h-7 w-7 rounded-full bg-(--cb-well)" />
          <span className="h-7 w-7 rounded-full bg-(--cb-well)" />
        </div>
        <div className="flex flex-1 flex-col justify-evenly gap-2 py-3">
          {[
            [0, 62],
            [0, 44],
            [1, 56],
            [0, 38],
            [1, 48],
          ].map(([me, w]) => (
            <span
              key={w}
              className={`h-9 rounded-2xl ${me ? OUTGOING_BUBBLE : "cb-well self-start"}`}
              style={{ width: `${w}%` }}
            />
          ))}
        </div>
        <div className="flex gap-1.5 pb-2">
          {[70, 88, 64].map((w) => (
            <span key={w} className="h-6 rounded-full shadow-[inset_0_0_0_1px_var(--cb-line-2)]" style={{ width: w }} />
          ))}
        </div>
        <span className="flex h-10 items-center rounded-full bg-(--cb-glass-2) pr-1 pl-4 shadow-[inset_0_0_0_1px_var(--cb-line-2)]">
          <Bone className="h-2 w-1/3" />
          <span className={`ml-auto h-8 w-8 rounded-full ${INK}`} />
        </span>
      </Blk>
      <Blk className="hidden flex-col items-stretch p-3 xl:flex">
        <span className="cb-av mx-auto mt-1 h-12 w-12" style={hue(206)} />
        <Bone className={`mx-auto mt-2.5 h-2.5 w-1/2 ${VAL}`} />
        <Bone className="mx-auto mt-1.5 h-1.5 w-1/3" />
        <div className="mt-3 grid flex-1 content-evenly gap-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} className={`grid gap-1.5 ${i % 2 ? "" : "border-t border-(--cb-line) pt-2"}`}>
              <Bone className={`h-1.5 ${i % 2 ? "w-4/5" : "w-1/3"}`} />
              {i % 2 ? null : <Bone className="h-2 w-2/3" />}
            </span>
          ))}
        </div>
      </Blk>
    </div>
  );
}
