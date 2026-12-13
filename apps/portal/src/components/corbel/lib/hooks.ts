"use client";

import { useEffect, useRef, useState } from "react";
export { useMediaQuery as useMedia } from "../../shared/hooks";

export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      if (e) setSize({ w: e.contentRect.width, h: e.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/**
 * State that starts from a prop and resets whenever the prop changes, while
 * the component may also set it itself. Uses React's "adjust state during
 * render" pattern instead of an effect.
 */
export function usePropState<T>(prop: T) {
  const [value, setValue] = useState(prop);
  const [prev, setPrev] = useState(prop);
  if (!Object.is(prop, prev)) {
    setPrev(prop);
    setValue(prop);
  }
  return [value, setValue] as const;
}

/** False until `value` first differs from its value on mount: lets a mount animation differ from later ones. */
export function useHasChanged<T>(value: T): boolean {
  const [initial] = useState(value);
  const [changed, setChanged] = useState(false);
  if (!changed && !Object.is(value, initial)) setChanged(true);
  return changed;
}
