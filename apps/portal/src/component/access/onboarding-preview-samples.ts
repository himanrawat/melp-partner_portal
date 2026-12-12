/** The onboarding modal preview's starting points (development only); a plain module so the preview route's server code can read it. */
export const PREVIEW_SAMPLES = ["blank", "started", "agreement", "payout"] as const;
export type PreviewSample = (typeof PREVIEW_SAMPLES)[number];
