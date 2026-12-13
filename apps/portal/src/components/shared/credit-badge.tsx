import type { CSSProperties } from "react";

const ON = new Set(["0,0", "4,0", "1,1", "3,1", "2,2"]);

/**
 * Attribution badge for the bento templates' author (vasnev.art).
 * It follows a `.dark` ancestor, or pass `dark` to force the dark look.
 */
export function CreditBadge({ className = "", dark = false }: Readonly<{ className?: string; dark?: boolean }>) {
  return (
    <a
      href="https://vasnev.art"
      target="_blank"
      rel="noopener"
      aria-label="Made by vasnev.art"
      className={`vb-badge ${dark ? "vb-dark" : ""} ${className}`}
    >
      <span className="vb-mark" aria-hidden="true">
        {Array.from({ length: 15 }, (_, i) => {
          const x = i % 5,
            y = Math.floor(i / 5);
          return <i key={i} className={ON.has(`${x},${y}`) ? "on" : undefined} style={{ "--x": x } as CSSProperties} />;
        })}
      </span>
      <span>
        <span className="vb-by">by</span> vasnev.art
      </span>
      <svg className="vb-arr" viewBox="0 0 12 12" aria-hidden="true">
        <path
          d="M3.5 8.5l5-5M4.5 3.5h4v4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <style>{BADGE_CSS}</style>
    </a>
  );
}

const BADGE_CSS = `
.vb-badge{--vb-bg:#fff;--vb-line:rgba(0,0,0,.08);--vb-fg:#0b0b0c;--vb-mut:rgba(0,0,0,.45);--vb-off:rgba(0,0,0,.14);--vb-on:#3c2cff;
  display:inline-flex;align-items:center;gap:9px;height:34px;padding:0 12px 0 11px;border-radius:17px;background:var(--vb-bg);border:1px solid var(--vb-line);
  color:var(--vb-fg);text-decoration:none;font:500 13px/1 Geist,ui-sans-serif,system-ui,-apple-system,sans-serif;letter-spacing:-.02em;
  box-shadow:0 8px 24px -14px rgba(0,0,0,.25);transition:border-color .25s,transform .25s cubic-bezier(.2,.9,.25,1)}
.dark .vb-badge,.vb-badge.vb-dark{--vb-bg:#111113;--vb-line:rgba(255,255,255,.1);--vb-fg:#fff;--vb-mut:rgba(255,255,255,.5);--vb-off:rgba(255,255,255,.16);--vb-on:#6a5cff;
  box-shadow:0 1px 0 rgba(255,255,255,.04) inset,0 8px 24px -12px rgba(0,0,0,.6)}
.vb-badge:hover{border-color:color-mix(in oklab,var(--vb-on) 45%,transparent)}
.vb-badge:active{transform:scale(.97)}
.vb-badge:focus-visible{outline:2px solid var(--vb-on);outline-offset:2px}
.vb-mark{display:grid;grid-template-columns:repeat(5,3px);grid-template-rows:repeat(3,3px);gap:2px}
.vb-mark i{width:3px;height:3px;border-radius:50%;background:var(--vb-off);transition:background .3s}
.vb-mark i.on{background:var(--vb-on)}
.vb-badge:hover .vb-mark i.on{animation:vb-wave .9s cubic-bezier(.3,1.4,.4,1) calc(var(--x)*60ms) 1}
.vb-badge:hover .vb-mark i:not(.on){background:color-mix(in oklab,var(--vb-on) 22%,transparent)}
@keyframes vb-wave{0%,100%{transform:none}40%{transform:translateY(-2px) scale(1.35)}}
.vb-by{color:var(--vb-mut)}
.vb-arr{height:12px;width:0;margin-left:-9px;opacity:0;color:var(--vb-mut);transform:translate(-4px,4px);transition:width .3s cubic-bezier(.2,.9,.25,1),opacity .25s,transform .3s cubic-bezier(.2,.9,.25,1),margin .3s}
.vb-badge:hover .vb-arr{width:12px;margin-left:0;opacity:1;transform:none;color:var(--vb-fg)}
@media (prefers-reduced-motion: reduce){.vb-badge:hover .vb-mark i.on{animation:none}}
`;
