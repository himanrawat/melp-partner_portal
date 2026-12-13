"use client";

import { Blk, Bone, INK, Ring, SkPills, SkSearch, SkStats, VAL, hue } from "../sketch-kit";

export function EmailSketch() {
  const st = [
    "var(--cb-up-soft)",
    "var(--cb-up-soft)",
    "var(--cb-primary-soft)",
    "var(--cb-well)",
    "var(--cb-up-soft)",
    "var(--cb-well)",
  ];
  return (
    <div className="flex flex-1 flex-col gap-2.5">
      <SkStats />
      <div className="flex items-center gap-2">
        <SkPills n={4} first={36} w={60} hideFrom={3} />
        <SkSearch className="hidden w-40 md:flex" />
        <span className={`ml-auto h-9 w-28 rounded-full ${INK}`} />
      </div>
      <Blk className="flex flex-1 flex-col p-3">
        <Bone className={`h-3 w-24 ${VAL}`} />
        <div className="mt-2 grid flex-1 content-evenly gap-2">
          {[196, 35, 330, 120, 210, 160].map((h, i) => (
            <span
              key={h}
              className={`flex items-center gap-3 border-t border-(--cb-line) pt-2 ${i > 4 ? "hidden sm:flex" : ""}`}
            >
              <span className="cb-thumb h-9 w-9 rounded-[11px]" style={hue(h)} />
              <span className="grid flex-1 gap-1.5">
                <Bone className="h-2.5 w-2/5" />
                <Bone className="h-1.5 w-3/5" />
              </span>
              <span className="hidden h-5 w-16 rounded-full sm:block" style={{ background: st[i] }} />
              <span className="hidden gap-1.5 md:flex">
                {i < 2 || i === 4 ? (
                  <>
                    <Ring v={[48, 41, 0, 0, 52][i] ?? 40} />
                    <Ring v={[12, 9, 0, 0, 14][i] ?? 10} />
                  </>
                ) : (
                  <span className="h-6 w-13.5" />
                )}
              </span>
              <Bone className={`h-2.5 w-12 ${VAL}`} />
            </span>
          ))}
        </div>
      </Blk>
    </div>
  );
}
