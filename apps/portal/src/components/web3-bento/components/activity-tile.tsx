"use client";

import { useMounted } from "../../shared/hooks";
import { EASE } from "../lib";
import type { Web3Activity } from "../types";
import { Tile } from "./tile";

function KindIcon({ kind }: Readonly<{ kind: Web3Activity["kind"] }>) {
  const p = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (kind === "swap")
    return (
      <svg {...p}>
        <path d="M7 7h12l-3-3M17 17H5l3 3" />
      </svg>
    );
  if (kind === "bridge")
    return (
      <svg {...p}>
        <path d="M3 17c3-6 15-6 18 0M7 13v4M17 13v4M12 11.5V17" />
      </svg>
    );
  if (kind === "stake")
    return (
      <svg {...p}>
        <path d="M12 3 4 7l8 4 8-4-8-4ZM4 12l8 4 8-4M4 17l8 4 8-4" />
      </svg>
    );
  if (kind === "mint")
    return (
      <svg {...p}>
        <path d="M12 3v18M3 12h18M6 6l12 12M18 6 6 18" />
      </svg>
    );
  return (
    <svg {...p}>
      <path d="M12 5v14m0 0-6-6m6 6 6-6" />
    </svg>
  );
}

/** The four most recent onchain actions with their status. */
export function ActivityTile({
  activity,
  accent,
  accent2,
}: Readonly<{ activity: readonly Web3Activity[]; accent: string; accent2: string }>) {
  const mounted = useMounted();
  const statusColor = { pending: accent, failed: accent2, confirmed: "var(--muted-foreground)" };
  return (
    <Tile title="Onchain activity" className="sm:col-span-2 lg:col-span-2 lg:col-start-3 lg:row-start-4">
      <ul className="-mx-2 -my-1">
        {activity.slice(0, 4).map((a, i) => (
          <li
            key={a.id}
            className="flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-muted/50"
            style={{
              opacity: mounted ? 1 : 0,
              transform: mounted ? "none" : "translateY(6px)",
              transition: `opacity 500ms ease ${300 + i * 70}ms, transform 500ms ${EASE} ${300 + i * 70}ms`,
            }}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-foreground">
              <KindIcon kind={a.kind} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium">{a.title}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {a.detail} · {a.time}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-[13px] font-medium tabular-nums">{a.amount}</p>
              <p
                className="mt-0.5 flex items-center justify-end gap-1 font-mono text-[10px] font-semibold"
                style={{ color: statusColor[a.status] }}
              >
                {a.status === "pending" && (
                  <svg
                    width="10"
                    height="10"
                    viewBox="0 0 24 24"
                    className="animate-spin motion-reduce:animate-none"
                    aria-hidden
                  >
                    <circle
                      cx="12"
                      cy="12"
                      r="9"
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity="0.3"
                      strokeWidth="3"
                    />
                    <path
                      d="M21 12a9 9 0 0 0-9-9"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
                {a.status}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </Tile>
  );
}
