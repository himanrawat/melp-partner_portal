"use client";

import { Blk, Bone, INK, SkStats, VAL, hue } from "../sketch-kit";

const ENABLED_SWITCH = `justify-end ${INK}`;

export function AutomationsSketch() {
  const flows = [
    [0, 1, 2, 1, 2],
    [0, 2, 1, 3, 2, 4],
    [0, 1, 2],
    [0, 2, 1, 2],
  ];
  const node = ["var(--cb-c1)", "var(--cb-c5)", "var(--cb-c2)", "var(--cb-c3)", "var(--cb-c4)"];
  return (
    <div className="flex flex-1 flex-col gap-2.5">
      <SkStats />
      <div className="grid flex-1 auto-rows-fr gap-2.5 sm:grid-cols-2">
        {flows.map((f, i) => (
          <Blk key={i} className={`${i > 1 ? "hidden sm:flex" : "flex"} flex-col p-3.5`}>
            <span className="flex items-start gap-2.5">
              <span className="cb-thumb h-9 w-9 rounded-[11px]" style={hue([208, 195, 328, 38][i] ?? 208)} />
              <span className="grid flex-1 gap-1.5 pt-0.5">
                <Bone className={`h-2.5 w-3/5 ${VAL}`} />
                <Bone className="h-1.5 w-4/5" />
              </span>
              <span
                className={`flex h-5 w-9 flex-none items-center rounded-full p-0.5 ${i === 2 ? "justify-start bg-(--cb-line-2)" : ENABLED_SWITCH}`}
              >
                <span className={`h-4 w-4 rounded-full ${i === 2 ? "bg-(--cb-float)" : "bg-(--cb-on-pill)"}`} />
              </span>
            </span>
            <span className="flex min-h-11 flex-1 items-center py-3">
              {f.map((k, j) => (
                <span key={f.slice(0, j + 1).join("-")} className="contents">
                  {j > 0 ? <span className="h-0.5 flex-1 bg-(--cb-line-2)" /> : null}
                  <span
                    className="h-6 w-6 flex-none rounded-lg"
                    style={{ background: `color-mix(in srgb,${node[k] ?? node[0]} ${j === 0 ? 90 : 45}%,transparent)` }}
                  />
                </span>
              ))}
            </span>
            <span className="grid grid-cols-3 gap-2 border-t border-dashed border-(--cb-line-2) pt-2.5">
              {[0, 1, 2].map((c) => (
                <span key={c} className="grid gap-1.5">
                  <Bone className="h-1.5 w-3/4" />
                  <Bone className={`h-2.5 w-1/2 ${VAL}`} />
                </span>
              ))}
            </span>
          </Blk>
        ))}
      </div>
    </div>
  );
}
