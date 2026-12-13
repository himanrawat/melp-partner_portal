"use client";

import { Blk, Bone, SkPills, SkSearch, SkStats, VAL, hue } from "../sketch-kit";

export function CustomersSketch() {
  const tags = ["var(--cb-sea-soft)", "var(--cb-warn-soft)", "var(--cb-up-soft)", "var(--cb-primary-soft)"];
  return (
    <div className="flex flex-1 flex-col gap-2.5">
      <div className="flex">
        <SkPills n={5} first={40} w={70} hideFrom={3} />
      </div>
      <SkStats />
      <Blk className="flex flex-1 flex-col p-3">
        <div className="flex items-center gap-2">
          <Bone className={`h-3 w-28 ${VAL}`} />
          <SkSearch className="ml-auto hidden w-40 sm:flex" />
          <span className="h-9 w-24 rounded-full bg-(--cb-glass-2) shadow-[inset_0_0_0_1px_var(--cb-line-2)]" />
        </div>
        <div className="mt-3 grid flex-1 content-evenly gap-2">
          {[206, 162, 12, 181, 330, 45, 120].map((h, i) => (
            <span
              key={h}
              className={`flex items-center gap-3 border-t border-(--cb-line) pt-2 ${i > 4 ? "hidden sm:flex" : ""}`}
            >
              <span className="cb-av h-8 w-8" style={hue(h)} />
              <span className="grid flex-1 gap-1.5">
                <Bone className="h-2.5 w-2/5" />
                <Bone className="h-2 w-3/5" />
              </span>
              <span className="hidden h-5 w-16 rounded-full sm:block" style={{ background: tags[i % 4] }} />
              <Bone className={`h-2.5 w-12 ${VAL}`} />
            </span>
          ))}
        </div>
      </Blk>
    </div>
  );
}
