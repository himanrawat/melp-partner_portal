import type { Web3Card } from "../types";

function Chip() {
  return (
    <svg width="26" height="20" viewBox="0 0 26 20" aria-hidden>
      <rect
        x="0.5"
        y="0.5"
        width="25"
        height="19"
        rx="4.5"
        fill="oklch(0.9 0.06 90)"
        stroke="oklch(0.62 0.07 80 / 0.6)"
      />
      <path
        d="M0.5 7h7.5v6H0.5M25.5 7H18v6h7.5M8 0.5v19M18 0.5v19M8 10h10"
        fill="none"
        stroke="oklch(0.6 0.07 80 / 0.55)"
        strokeWidth="0.9"
      />
    </svg>
  );
}

/** One payment card: gradient face, holographic film that follows `glare`, chip and last four digits. */
export function CardFace({ c, glare }: Readonly<{ c: Web3Card; glare: number }>) {
  return (
    <>
      <span
        aria-hidden
        className="absolute inset-0 overflow-hidden rounded-xl"
        style={{
          backgroundImage: [
            "linear-gradient(180deg, oklch(1 0 0 / 0.3) 0%, transparent 34%)",
            `radial-gradient(110% 90% at 100% 0%, ${c.color2} 0%, transparent 60%)`,
            `linear-gradient(135deg, ${c.color} 0%, ${c.color2} 100%)`,
          ].join(", "),
          boxShadow: "inset 0 1px 0 oklch(1 0 0 / 0.5), inset 0 0 0 1px oklch(1 0 0 / 0.16)",
        }}
      >
        <span
          className="absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(115deg, transparent 18%, oklch(0.9 0.12 350 / 0.55) 32%, oklch(0.92 0.1 220 / 0.55) 42%, oklch(0.94 0.14 130 / 0.5) 52%, oklch(0.92 0.12 60 / 0.45) 62%, transparent 78%)",
            backgroundSize: "260% 100%",
            backgroundPosition: `${glare}% 0`,
            mixBlendMode: "soft-light",
            transition: "background-position 700ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      </span>

      <span className="relative flex items-center justify-between gap-3 px-4 pt-4">
        <span className="flex min-w-0 items-center gap-2.5">
          {c.logo ?? <Chip />}
          <span className="truncate text-[13px] font-bold tracking-tight">{c.label}</span>
        </span>
        <span className="shrink-0 font-mono text-[12px] font-semibold tabular-nums">**** {c.last4}</span>
      </span>

      <span className="absolute right-4 bottom-3.5 opacity-70" aria-hidden>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <path
            d="M8.5 7.5a6 6 0 0 1 0 9M12 5a9.5 9.5 0 0 1 0 14M15.5 2.5a13 13 0 0 1 0 19"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      </span>
    </>
  );
}
