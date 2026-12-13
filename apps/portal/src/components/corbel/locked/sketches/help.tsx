"use client";

import { Blk, Bone, INK, VAL, hue } from "../sketch-kit";

export function HelpSketch() {
  return (
    <div className="flex flex-1 flex-col gap-2.5">
      <div className="cb-ocean grid gap-2.5 p-4">
        <Bone className="h-4 w-2/5 bg-(--cb-text) opacity-80" />
        <Bone className="h-2 w-1/2" />
        <span className="mt-1 flex h-10 items-center gap-2 rounded-full bg-white/90 px-3.5 [.cb[data-theme=dark]_&]:bg-white/15">
          <span className="h-3.5 w-3.5 rounded-full shadow-[inset_0_0_0_1.5px_rgba(20,32,42,.35)] [.cb[data-theme=dark]_&]:shadow-[inset_0_0_0_1.5px_rgba(255,255,255,.4)]" />
          <span className="h-2 w-1/3 rounded-full bg-[rgba(20,32,42,.2)] [.cb[data-theme=dark]_&]:bg-white/25" />
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {[208, 30, 45, 190, 160, 330].map((h, i) => (
          <Blk key={h} className={`flex items-center gap-2.5 p-2.5 ${i > 3 ? "max-sm:hidden" : ""}`}>
            <span className="cb-thumb h-8 w-8 rounded-[10px]" style={hue(h)} />
            <span className="grid flex-1 gap-1.5">
              <Bone className="h-2 w-4/5" />
              <Bone className="h-1.5 w-1/2" />
            </span>
          </Blk>
        ))}
      </div>
      <div className="grid flex-1 gap-2.5 sm:grid-cols-3">
        <Blk className="flex flex-col p-3.5 sm:col-span-2">
          <Bone className={`h-2.5 w-1/3 ${VAL}`} />
          <div className="mt-2 grid flex-1 content-evenly gap-2">
            {[78, 64, 84, 58, 70, 62].map((w, i) => (
              <span
                key={w}
                className={`flex items-center gap-3 border-t border-(--cb-line) pt-2 ${i > 3 ? "hidden sm:flex" : ""}`}
              >
                <span className="h-2.5 rounded-full bg-(--cb-line-2)" style={{ width: `${w}%` }} />
                <span className="ml-auto h-6 w-6 flex-none rounded-full bg-(--cb-well)" />
              </span>
            ))}
          </div>
        </Blk>
        <div className="hidden grid-rows-[auto_1fr] gap-2.5 sm:grid">
          <Blk className="grid gap-2 p-3.5">
            <Bone className={`h-2.5 w-1/2 ${VAL}`} />
            <Bone className="h-1.5 w-4/5" />
            <span className={`mt-1 h-8 rounded-full ${INK}`} />
          </Blk>
          <Blk className="flex flex-col p-3.5">
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-(--cb-up)" />
              <Bone className="h-2 w-1/2" />
            </span>
            <div className="mt-3 grid flex-1 content-evenly gap-2.5">
              {[0, 1, 2].map((r) => (
                <span key={r} className="grid gap-1.5">
                  <Bone className="h-1.5 w-1/3" />
                  <span className="flex h-5 gap-0.5">
                    {Array.from({ length: 24 }, (_, i) => (
                      <span
                        key={i}
                        className="flex-1 rounded-xs"
                        style={{
                          background: (i * 7 + r * 5) % 23 === 4 ? "var(--cb-c5)" : "var(--cb-up)",
                          opacity: 0.75,
                        }}
                      />
                    ))}
                  </span>
                </span>
              ))}
            </div>
          </Blk>
        </div>
      </div>
    </div>
  );
}
