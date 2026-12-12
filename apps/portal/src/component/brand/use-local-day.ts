"use client";

import { useSyncExternalStore } from "react";
import { localDay } from "./brand-model";

/** A little past local midnight, so the new day has begun when the timer fires. */
const PAST_MIDNIGHT_MS = 1000;

function msToNextDay(now: Date): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now.getTime() + PAST_MIDNIGHT_MS;
}

/** Calls back at each local midnight, and when the page is shown again (a sleeping device may have missed the timer). */
function subscribe(onChange: () => void): () => void {
  let timer = 0;
  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      onChange();
      schedule();
    }, msToNextDay(new Date()));
  };
  const onVisible = () => {
    if (document.visibilityState !== "visible") return;
    onChange();
    schedule();
  };
  schedule();
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/** The day as a string: equal until the day changes, so it is a stable snapshot. */
const clientDay = () => localDay(new Date());
/** The server can't know the member's time zone: no day, so nothing is counted until the page runs in the browser. */
const serverDay = () => null;

/**
 * Today's calendar day in the member's time zone, kept current while the page
 * stays open. null while rendering on the server and hydrating, so the server's
 * day never shows (or mismatches) for a member in another time zone.
 */
export function useLocalDay(): string | null {
  return useSyncExternalStore(subscribe, clientDay, serverDay);
}
