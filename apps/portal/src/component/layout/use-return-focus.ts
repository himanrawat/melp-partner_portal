"use client";

import { useCallback, useRef } from "react";

/**
 * Where focus goes when a sheet finishes closing. A view names a heading with
 * `focusAfterClose(id)` before it closes the sheet (after a send, or when
 * access ends); the sheet asks `returnFocusTo()` once its exit animation is
 * over, so focus never moves behind a sheet that is still on screen. With no
 * heading named, the sheet returns focus to the element that opened it.
 */
export function useReturnFocus(): Readonly<{
  focusAfterClose: (id: string) => void;
  keepFocus: () => void;
  returnFocusTo: () => string | false | null;
}> {
  const pending = useRef<string | false | null>(null);
  const focusAfterClose = useCallback((id: string) => {
    pending.current = id;
  }, []);
  /** Another sheet opens as this one closes: focus stays with the new sheet. */
  const keepFocus = useCallback(() => {
    pending.current = false;
  }, []);
  const returnFocusTo = useCallback(() => {
    const id = pending.current;
    pending.current = null;
    return id;
  }, []);
  return { focusAfterClose, keepFocus, returnFocusTo };
}
