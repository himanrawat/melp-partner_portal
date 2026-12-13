"use client";

import { useEffect, useState } from "react";
import type { ApiResult } from "../../lib/api/result";
import { failureKey, isAccessLoss, type AccessLoss, type FailureKey } from "./earnings-model";

/** One section's read: loading, the data, or why nothing is shown. */
export type Read<T> =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; data: T }>
  | Readonly<{ status: "failed"; failure: FailureKey }>;

/**
 * Reads one section's data when it mounts and again on `retry`. Each section
 * of the Earnings page reads on its own, so totals can fail while the rows
 * show (docs/PHASES.md, Screens: totals and ledger rows load separately). A
 * lost session or a denial is reported through `onAccessLost`, which hides
 * every amount on the page; an answer that arrives after the section has
 * gone or been read again is ignored.
 */
export function useRead<T>(
  read: () => Promise<ApiResult<T>>,
  onAccessLost: (loss: AccessLoss) => void,
): [Read<T>, () => void] {
  const [state, setState] = useState<Read<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    void read().then((result) => {
      if (!live) return;
      if (result.kind === "ok") {
        setState({ status: "ready", data: result.data });
        return;
      }
      const failure = failureKey(result);
      setState({ status: "failed", failure });
      if (isAccessLoss(failure)) onAccessLost(failure);
    });
    return () => {
      live = false;
    };
  }, [read, onAccessLost, attempt]);

  const retry = () => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  };
  return [state, retry];
}
