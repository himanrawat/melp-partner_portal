"use client";

import { Blk, Bone, HUES, INK, Ring, SkPills, VAL, hue } from "../sketch-kit";

export const WS_COLS: { dot: string; cards: number; tags: string[] }[] = [
  { dot: "var(--cb-faint)", cards: 3, tags: ["var(--cb-c2)", "var(--cb-c3)", "var(--cb-c5)"] },
  { dot: "var(--cb-primary)", cards: 2, tags: ["var(--cb-c1)", "var(--cb-c4)"] },
  { dot: "var(--cb-c5)", cards: 1, tags: ["var(--cb-c4)"] },
  { dot: "var(--cb-up)", cards: 2, tags: ["var(--cb-faint)", "var(--cb-c3)"] },
];

export function WorkspaceSketch() {
  return (
    <div className="flex flex-1 flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <SkPills n={2} first={92} w={76} />
      </div>
      <Blk className="flex flex-wrap items-center gap-x-4 gap-y-3 p-3.5">
        <span className="flex min-w-0 flex-[1_1_200px] items-start gap-2.5">
          <span className="mt-1 h-2.5 w-2.5 flex-none rounded-[3px] bg-(--cb-c1)" />
          <span className="grid flex-1 gap-2">
            <Bone className={`h-2.5 w-4/5 ${VAL}`} />
            <Bone className="h-1.5 w-2/5" />
          </span>
        </span>
        <span className="flex items-center gap-3">
          <span className="hidden sm:flex">
            {[206, 162, 12, 181, 330].map((h) => (
              <span
                key={h}
                className="cb-thumb -ml-1 h-6 w-6 rounded-full shadow-[0_0_0_2px_var(--cb-surface)] first:ml-0"
                style={hue(h)}
              />
            ))}
          </span>
          <Ring v={25} />
          <span className={`h-8 w-24 rounded-full ${INK}`} />
        </span>
      </Blk>
      <div className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-4">
        {WS_COLS.map((col, ci) => (
          <div
            key={col.dot}
            className={`flex min-w-0 flex-col rounded-2xl bg-(--cb-well) p-1.5 ${ci > 1 ? "hidden sm:flex" : ""}`}
          >
            <span className="flex h-7 items-center gap-2 px-1.5">
              <span className="h-2 w-2 flex-none rounded-full" style={{ background: col.dot }} />
              <Bone className={`h-2 w-1/2 ${VAL}`} />
              <span className="ml-auto h-4 w-4 rounded-[5px] bg-(--cb-line)" />
            </span>
            <div className="mt-1 grid flex-1 auto-rows-fr gap-1.5">
              {[0, 1, 2].map((r) =>
                r < col.cards ? (
                  <Blk key={r} className="flex flex-col justify-between gap-2 bg-(--cb-surface) p-2.5">
                    <span className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: col.tags[r] }} />
                      <Bone className="h-1.5 w-1/4" />
                    </span>
                    <span className="grid gap-1.5">
                      <Bone className="h-2 w-11/12" />
                      <Bone className="h-2 w-3/5" />
                    </span>
                    <span className="h-1 overflow-hidden rounded-full bg-(--cb-line)">
                      <span
                        className="block h-full rounded-full bg-(--cb-primary)"
                        style={{ width: `${[40, 65, 100][(ci + r) % 3]}%` }}
                      />
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span
                        className="cb-thumb h-5 w-5 rounded-full"
                        style={hue(HUES[(ci * 3 + r) % HUES.length] ?? 210)}
                      />
                      <Bone className="h-1.5 w-1/3" />
                    </span>
                  </Blk>
                ) : (
                  <span key={r} className="rounded-[14px] border border-dashed border-(--cb-line-2)" />
                ),
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
