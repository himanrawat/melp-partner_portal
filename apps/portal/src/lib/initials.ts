const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function initialsOf(name: string, locale?: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => {
      const first = graphemes.segment(word).containing(0)?.segment;
      return first?.toLocaleUpperCase(locale) ?? "";
    })
    .join("");
}
