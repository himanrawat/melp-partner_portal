import type { CSSProperties, ReactNode } from "react";
import { Check, CircleAlert, Lock, Plus, RotateCw, Search, X } from "lucide-react";
import { toneColors, type StateKind } from "./state-kind";

/*
 * "Product snapshot" illustrations: a small, word-free slice of the portal
 * caught in the state. Shapes stand in for text, so nothing here needs
 * translating and the scenes mirror for right-to-left locales through
 * logical properties. Decorative only: the panel's heading carries the meaning.
 */

/** Relative bar heights of a generic chart silhouette (percent). Decorative, not data. */
const BAR_SHAPE = [30, 50, 42, 68, 58, 86, 74] as const;
/** The bar the snapshot picks out, so the chart reads as live rather than flat. */
const HIGHLIGHTED_BAR = 5;
/** HTTP status shown in the not-found scene: a protocol value, the same in every language. */
const NOT_FOUND_STATUS = 404;

type Tone = Readonly<{ soft: string; strong: string }>;

function Line({ width, strong = false }: Readonly<{ width: string; strong?: boolean }>) {
  const color = strong ? "bg-(--cb-text) opacity-70" : "bg-(--cb-line-2)";
  return <span className={`block h-1.5 rounded-full ${color}`} style={{ width }} />;
}

function Card({ className, children }: Readonly<{ className: string; children: ReactNode }>) {
  return (
    <div
      className={`absolute flex flex-col gap-1.5 rounded-xl bg-(--cb-surface) p-2.5 shadow-[inset_0_0_0_1px_var(--cb-line)] ${className}`}
    >
      {children}
    </div>
  );
}

function Bars({ highlight }: Readonly<{ highlight: boolean }>) {
  return (
    <div className="flex h-12 items-end gap-1">
      {BAR_SHAPE.map((height, index) => {
        const lit = highlight && index === HIGHLIGHTED_BAR;
        return (
          <span
            key={`bar-${height}-${index}`}
            className={`flex-1 rounded-t-[3px] ${lit ? "bg-(--cb-primary)" : "bg-(--cb-primary-soft)"}`}
            style={{ height: `${height}%` }}
          />
        );
      })}
    </div>
  );
}

/** A floating notice over the scene: an icon in the state's tone and a line of placeholder text. */
function Toast({
  tone,
  icon,
  children,
  className = "top-[56%]",
}: Readonly<{ tone: Tone; icon: ReactNode; children?: ReactNode; className?: string }>) {
  return (
    <div
      className={`absolute inset-x-[12%] flex items-center gap-2 rounded-full bg-(--cb-surface) px-2.5 py-2 shadow-[var(--cb-shadow-pop),inset_0_0_0_1px_var(--cb-line)] ${className}`}
    >
      <span
        className="grid h-5 w-5 flex-none place-items-center rounded-full"
        style={{ background: tone.soft, color: tone.strong }}
      >
        {icon}
      </span>
      <span className="flex-1">
        <Line width="70%" />
      </span>
      {children}
    </div>
  );
}

function MiniButton({ children }: Readonly<{ children?: ReactNode }>) {
  return (
    <span className="inline-flex h-4.5 min-w-9 items-center justify-center gap-1 self-start rounded-full bg-(--cb-pill) px-2 text-(--cb-on-pill)">
      {children}
    </span>
  );
}

function Chip() {
  return (
    <span className="inline-flex h-4.5 items-center gap-1 rounded-full bg-(--cb-primary-soft) px-2">
      <span className="block h-1.5 w-7 rounded-full bg-(--cb-text) opacity-50" />
      <X size={9} strokeWidth={3} />
    </span>
  );
}

function EmptyScene() {
  return (
    <>
      <Card className="inset-s-[7%] top-3 w-[64%]">
        <Line width="40%" strong />
        <Bars highlight />
      </Card>
      <Card className="inset-e-[6%] top-12 w-[54%] shadow-[var(--cb-shadow-pop),inset_0_0_0_1px_var(--cb-line)]">
        <Line width="55%" strong />
        <span className="flex h-4.5 items-center rounded-md px-1.5 shadow-[inset_0_0_0_1px_var(--cb-line-2)]">
          <Line width="50%" />
        </span>
        <span className="flex h-4.5 items-center gap-1 rounded-md px-1.5 shadow-[inset_0_0_0_1.5px_var(--cb-primary)]">
          <Line width="45%" strong />
          <span className="h-2.5 w-px bg-(--cb-primary) motion-safe:animate-pulse" />
        </span>
        <MiniButton>
          <Plus size={10} strokeWidth={3} />
        </MiniButton>
      </Card>
    </>
  );
}

function NoResultsScene() {
  return (
    <Card className="inset-x-[8%] inset-y-3">
      <div className="flex gap-1">
        <Chip />
        <Chip />
      </div>
      {[1, 0.6, 0.3].map((opacity) => (
        <span
          key={`row-${opacity}`}
          className="h-4 rounded-md shadow-[inset_0_0_0_1px_var(--cb-line-2)]"
          style={{ opacity }}
        />
      ))}
      <span className="absolute inset-e-2.5 bottom-2.5 inline-flex h-5 items-center gap-1 rounded-full bg-(--cb-pill) px-2 text-[10px] font-semibold text-(--cb-on-pill)">
        <Search size={10} strokeWidth={3} />0
      </span>
    </Card>
  );
}

function LoadFailedScene({ tone }: Readonly<{ tone: Tone }>) {
  return (
    <>
      <Card className="inset-s-[7%] top-3 w-[64%] opacity-50 grayscale">
        <Line width="40%" strong />
        <Bars highlight={false} />
      </Card>
      <Toast tone={tone} icon={<CircleAlert size={12} strokeWidth={2.4} />}>
        <MiniButton>
          <RotateCw size={10} strokeWidth={3} />
        </MiniButton>
      </Toast>
    </>
  );
}

function NoAccessScene({ tone }: Readonly<{ tone: Tone }>) {
  return (
    <>
      <Card className="inset-s-[7%] top-3 w-[64%] opacity-70 blur-[3px]">
        <Line width="40%" strong />
        <Bars highlight />
      </Card>
      <Toast tone={tone} icon={<Lock size={11} strokeWidth={2.4} />} className="top-[40%]">
        <span className="h-4.5 w-10 rounded-full bg-(--cb-primary-soft)" />
      </Toast>
    </>
  );
}

function NotFoundScene() {
  return (
    <Card className="inset-x-[8%] inset-y-3 gap-0 overflow-hidden p-0">
      <div className="flex items-center gap-1 border-b border-(--cb-line) px-2 py-1.5">
        {["a", "b", "c"].map((dot) => (
          <i key={dot} className="h-1.5 w-1.5 rounded-full bg-(--cb-line-2)" />
        ))}
        <span className="ms-1.5 flex h-3.5 flex-1 items-center rounded-full bg-(--cb-surface-2) px-2">
          <Line width="60%" />
        </span>
      </div>
      <div className="grid flex-1 place-items-center text-[40px] font-bold tracking-[-0.04em] text-(--cb-line-2)">
        {NOT_FOUND_STATUS}
      </div>
    </Card>
  );
}

function LockedScene({ tone }: Readonly<{ tone: Tone }>) {
  return (
    <Card className="inset-x-[8%] inset-y-3">
      <div className="flex items-center justify-between">
        <Line width="50%" strong />
        <Lock size={13} strokeWidth={2.2} style={{ color: tone.strong }} />
      </div>
      <span className="block h-1.5 rounded-full bg-(--cb-surface-2) shadow-[inset_0_0_0_1px_var(--cb-line)]">
        <span className="block h-full w-1/3 rounded-full bg-(--cb-primary)" />
      </span>
      <span className="flex items-center gap-1.5">
        <Check size={11} strokeWidth={3} />
        <Line width="50%" />
      </span>
      <span className="flex items-center gap-1.5 opacity-60">
        <span className="h-2.5 w-2.5 rounded-full shadow-[inset_0_0_0_1.5px_var(--cb-line-2)]" />
        <Line width="40%" />
      </span>
      <span className="flex items-center gap-1.5 opacity-60">
        <span className="h-2.5 w-2.5 rounded-full shadow-[inset_0_0_0_1.5px_var(--cb-line-2)]" />
        <Line width="55%" />
      </span>
    </Card>
  );
}

function PendingScene() {
  return (
    <Card className="inset-x-[8%] inset-y-3 justify-center gap-2.5">
      <span className="flex items-center gap-2">
        <span className="grid h-4 w-4 place-items-center rounded-full bg-(--cb-pill) text-(--cb-on-pill)">
          <Check size={9} strokeWidth={3.4} />
        </span>
        <Line width="45%" />
      </span>
      <span className="flex items-center gap-2">
        <span className="h-4 w-4 rounded-full bg-(--cb-primary) shadow-[0_0_0_4px_var(--cb-primary-soft)] motion-safe:animate-pulse" />
        <Line width="55%" strong />
      </span>
      <span className="flex items-center gap-2 opacity-60">
        <span className="h-4 w-4 rounded-full shadow-[inset_0_0_0_1.5px_var(--cb-line-2)]" />
        <Line width="40%" />
      </span>
    </Card>
  );
}

function SuccessScene({ tone }: Readonly<{ tone: Tone }>) {
  const lit: CSSProperties = { background: tone.soft, boxShadow: `inset 0 0 0 1.5px ${tone.strong}` };
  return (
    <>
      <Card className="inset-x-[8%] top-3">
        <span className="flex h-5 items-center gap-1.5 rounded-md px-1.5" style={lit}>
          <Line width="40%" strong />
        </span>
        <span className="flex h-5 items-center rounded-md px-1.5 shadow-[inset_0_0_0_1px_var(--cb-line)]">
          <Line width="55%" />
        </span>
        <span className="flex h-5 items-center rounded-md px-1.5 shadow-[inset_0_0_0_1px_var(--cb-line)]">
          <Line width="35%" />
        </span>
      </Card>
      <Toast tone={tone} icon={<Check size={12} strokeWidth={3} />} className="bottom-3" />
    </>
  );
}

function Scene({ kind, tone }: Readonly<{ kind: StateKind; tone: Tone }>) {
  switch (kind) {
    case "empty":
      return <EmptyScene />;
    case "noResults":
      return <NoResultsScene />;
    case "loadFailed":
      return <LoadFailedScene tone={tone} />;
    case "noAccess":
      return <NoAccessScene tone={tone} />;
    case "notFound":
      return <NotFoundScene />;
    case "locked":
      return <LockedScene tone={tone} />;
    case "pending":
      return <PendingScene />;
    case "success":
      return <SuccessScene tone={tone} />;
  }
}

export type IllustrationSize = "regular" | "compact";

/** The decorative scene for one state, in a rounded frame. Hidden from assistive technology. */
export function StateIllustration({
  kind,
  size = "regular",
  className = "",
}: Readonly<{ kind: StateKind; size?: IllustrationSize; className?: string }>) {
  const frame = "relative overflow-hidden rounded-2xl bg-(--cb-surface-2) text-(--cb-text)";
  if (size === "compact") {
    // the regular 320 × 150 scene drawn at three quarters, so every scene keeps its proportions
    return (
      <div aria-hidden="true" className={`${frame} h-28 w-60 flex-none ${className}`}>
        <div className="absolute top-0 left-0 h-37.5 w-[320px] origin-top-left scale-75">
          <Scene kind={kind} tone={toneColors(kind)} />
        </div>
      </div>
    );
  }
  return (
    <div aria-hidden="true" className={`${frame} h-37.5 w-full max-w-[320px] ${className}`}>
      <Scene kind={kind} tone={toneColors(kind)} />
    </div>
  );
}
