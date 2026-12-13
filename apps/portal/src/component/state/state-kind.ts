/*
 * The states a data view can be in besides "has data", and the tone each one
 * is drawn in. Tones map to Corbel palette tokens (components/corbel/styles.ts),
 * so every palette and theme recolours the illustrations without new assets.
 */

export const STATE_KINDS = [
  "empty",
  "noResults",
  "loadFailed",
  "noAccess",
  "notFound",
  "locked",
  "pending",
  "success",
] as const;
export type StateKind = (typeof STATE_KINDS)[number];

export type StateTone = "primary" | "danger" | "warning" | "success";

/** Problems the person did not cause read as danger; gates they can clear read as warning. */
export const STATE_TONE: Readonly<Record<StateKind, StateTone>> = {
  empty: "primary",
  noResults: "primary",
  loadFailed: "danger",
  noAccess: "warning",
  notFound: "primary",
  locked: "warning",
  pending: "primary",
  success: "success",
};

export type ToneColors = Readonly<{ soft: string; strong: string }>;

const TONE_COLORS: Readonly<Record<StateTone, ToneColors>> = {
  primary: { soft: "var(--cb-primary-soft)", strong: "var(--cb-primary)" },
  danger: { soft: "var(--cb-down-soft)", strong: "var(--cb-down)" },
  warning: { soft: "var(--cb-warn-soft)", strong: "var(--cb-warn)" },
  success: { soft: "var(--cb-up-soft)", strong: "var(--cb-up)" },
};

export function toneColors(kind: StateKind): ToneColors {
  return TONE_COLORS[STATE_TONE[kind]];
}
