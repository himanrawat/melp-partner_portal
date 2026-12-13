"use client";

import { Blk, Bone, SkPills, VAL, hue } from "../sketch-kit";

export function AnalyticsSketch() {
  const tones = ["cb-sky", "cb-mint", "cb-lemon", "cb-coral", ""];
  return (
    <div className="flex flex-1 flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <SkPills n={4} first={34} w={38} />
        <SkPills n={3} first={30} w={50} hideFrom={2} />
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {tones.map((t, i) => {
          const cls = t
            ? `cb-tile ${t} relative min-w-0 rounded-[16px]`
            : "relative min-w-0 rounded-[16px] bg-[var(--cb-glass-2)] shadow-[inset_0_0_0_1px_var(--cb-line)]";
          return (
            <div key={i} className={`${cls} p-3 ${i === 4 ? "hidden sm:block" : ""}`}>
              <Bone className="h-2 w-3/5" />
              <Bone className={`mt-2.5 h-4 w-1/2 ${VAL}`} />
              <svg aria-hidden="true" viewBox="0 0 100 24" preserveAspectRatio="none" className="mt-2.5 h-5 w-full">
                <path
                  d={
                    [
                      "M0 20 L20 14 L40 16 L60 8 L80 10 L100 3",
                      "M0 16 L20 18 L40 10 L60 12 L80 6 L100 8",
                      "M0 12 L20 10 L40 14 L60 6 L80 8 L100 4",
                      "M0 6 L20 10 L40 8 L60 14 L80 12 L100 16",
                      "M0 18 L20 12 L40 14 L60 9 L80 11 L100 6",
                    ][i]
                  }
                  fill="none"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  style={{ stroke: "var(--cb-text)", opacity: 0.55 }}
                />
              </svg>
            </div>
          );
        })}
      </div>
      <div className="grid flex-1 gap-2.5 sm:grid-cols-3">
        <Blk className="flex flex-col p-3 sm:col-span-2">
          <span className="flex items-center gap-2">
            <Bone className={`h-2.5 w-1/4 ${VAL}`} />
            <Bone className="ml-auto h-2 w-16" />
          </span>
          <svg
            aria-hidden="true"
            viewBox="0 0 300 100"
            preserveAspectRatio="none"
            className="mt-3 min-h-25 w-full flex-1"
          >
            <path
              d="M0 78 C40 70 60 44 100 52 S160 24 200 36 S260 12 300 20 V100 H0Z"
              style={{ fill: "var(--cb-hatch-bg)" }}
            />
            <path
              d="M0 70 C40 76 70 60 110 66 S170 52 210 58 S270 46 300 50"
              fill="none"
              strokeWidth={2}
              strokeDasharray="5 5"
              vectorEffect="non-scaling-stroke"
              style={{ stroke: "var(--cb-line-2)" }}
            />
            <path
              d="M0 78 C40 70 60 44 100 52 S160 24 200 36 S260 12 300 20"
              fill="none"
              strokeWidth={2.5}
              vectorEffect="non-scaling-stroke"
              style={{ stroke: "var(--cb-c1)" }}
            />
          </svg>
        </Blk>
        <Blk className="hidden place-items-center p-3 sm:grid">
          <span
            className="aspect-square w-[min(72%,170px)] rounded-full [mask:radial-gradient(circle,transparent_55%,#000_56%)]"
            style={{ background: "conic-gradient(var(--cb-c1) 0 58%,var(--cb-c2) 0 100%)" }}
          />
        </Blk>
      </div>
      <div className="grid flex-1 gap-2.5 sm:grid-cols-3">
        <Blk className="grid content-evenly gap-2 p-3">
          {[100, 64, 38, 21, 12].map((w) => (
            <span key={w} className="flex items-center gap-2">
              <span className="h-4 rounded-md bg-(--cb-c1)" style={{ width: `${w * 0.7}%`, opacity: 0.35 + w / 160 }} />
              <Bone className="h-1.5 w-6" />
            </span>
          ))}
        </Blk>
        <Blk className="hidden content-center p-3 sm:grid">
          <div className="grid grid-cols-8 gap-0.75">
            {Array.from({ length: 56 }, (_, i) => {
              const l = (i * 37 + (i % 7) * 11) % 5;
              return (
                <span key={i} className="aspect-square rounded-sm" style={{ background: `var(--cb-heat-${l})` }} />
              );
            })}
          </div>
        </Blk>
        <Blk className="hidden content-evenly gap-2 p-3 sm:grid">
          {[210, 35, 190, 120].map((h, i) => (
            <span key={h} className="flex items-center gap-2">
              <span className="cb-thumb h-6 w-6 rounded-lg" style={hue(h)} />
              <Bone className="h-2 flex-1" />
              <Bone className={`h-2 w-7 ${i === 0 ? VAL : ""}`} />
            </span>
          ))}
        </Blk>
      </div>
    </div>
  );
}
