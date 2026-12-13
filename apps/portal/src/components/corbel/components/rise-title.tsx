"use client";

import { motion } from "motion/react";
import { EXPO } from "../lib/motion";

/** Letters ride up out of a per-word mask. */
export function RiseTitle({ text, className = "" }: Readonly<{ text: string; className?: string }>) {
  const words = [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(text)];
  const joinedScript = /\p{Script=Arabic}|\p{Script=Devanagari}/u.test(text);
  let n = 0;
  return (
    <h1
      aria-label={text}
      className={`text-[28px] leading-[1.04] font-semibold tracking-tight lg:text-[clamp(28px,2.4vw,38px)] ${className}`}
    >
      {words.map(({ segment, isWordLike }, wi) =>
        isWordLike ? (
          <span key={wi} aria-hidden="true" className="mb-[-0.08em] inline-block overflow-hidden pb-[.08em] align-top">
            {(joinedScript
              ? [segment]
              : [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(segment)].map(
                  (part) => part.segment,
                )
            ).map((c, ci) => {
              const d = n++ * 0.02;
              return (
                <motion.span
                  key={`${c}-${ci}`}
                  className="inline-block"
                  initial={{ y: "110%" }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.8, ease: EXPO, delay: d }}
                >
                  {c}
                </motion.span>
              );
            })}
          </span>
        ) : (
          <span key={wi} aria-hidden="true">
            {segment}
          </span>
        ),
      )}
    </h1>
  );
}
