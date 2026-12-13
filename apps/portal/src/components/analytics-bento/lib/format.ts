export const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/** Smooth path through points (Catmull-Rom drawn as cubic Béziers). */
export function smoothPath(points: [number, number][]): string {
  const n = points.length;
  const first = points[0];
  if (n < 2 || !first) return "";
  const at = (i: number) => points[Math.max(0, Math.min(n - 1, i))]!;
  let d = `M${first[0]},${first[1]}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1),
      p1 = at(i),
      p2 = at(i + 1),
      p3 = at(i + 2),
      k = 0.18;
    d += `C${p1[0] + (p2[0] - p0[0]) * k},${p1[1] + (p2[1] - p0[1]) * k} ${p2[0] - (p3[0] - p1[0]) * k},${p2[1] - (p3[1] - p1[1]) * k} ${p2[0]},${p2[1]}`;
  }
  return d;
}
