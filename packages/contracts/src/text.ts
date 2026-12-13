import { z } from "zod";

const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });

/** User-perceived characters (grapheme clusters), not UTF-16 code units: an emoji or an accented letter counts once. */
export function characterCount(text: string): number {
  return Array.from(graphemes.segment(text)).length;
}

/**
 * Trimmed text of `min` to `max` characters as people count them, so a limit
 * shown as "2,000 characters" holds for every script and emoji.
 */
export function boundedText(min: number, max: number) {
  return z
    .string()
    .trim()
    .refine(
      (text) => {
        const count = characterCount(text);
        return count >= min && count <= max;
      },
      { message: `between ${min} and ${max} characters` },
    );
}
