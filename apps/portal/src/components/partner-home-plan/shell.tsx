"use client";

import { Handshake, House, Moon, Palette, Settings, Sun, Users, Wallet } from "lucide-react";
import { Avatar } from "../corbel/components/avatar";
import { initialsOf } from "../corbel/lib/format";
import { PARTNER } from "./data";

const NAV = [
  { id: "home", label: "Home", Icon: House },
  { id: "deals", label: "Deals", Icon: Handshake },
  { id: "earnings", label: "Earnings", Icon: Wallet },
  { id: "brand", label: "Brand requests", Icon: Palette },
  { id: "team", label: "Team", Icon: Users },
] as const;

/** Static copy of the portal frame: left dock, org badge, user avatar. */
export function PlanShell({
  dark,
  onTheme,
  children,
}: Readonly<{ dark: boolean; onTheme: () => void; children: React.ReactNode }>) {
  return (
    <>
      <nav aria-label="Pages" className="fixed inset-y-0 inset-s-5 z-40 hidden items-center lg:flex">
        <div className="flex flex-col gap-1.5 rounded-full bg-(--cb-dock) p-1.5 text-(--cb-on-dock) shadow-(--cb-shadow-pop)">
          {NAV.map(({ id, label, Icon }) => (
            <span key={id} aria-current={id === "home" ? "page" : undefined} className="cb-dock-btn">
              <Icon size={19} strokeWidth={1.6} aria-hidden="true" />
              <span className="cb-tipr">{label}</span>
            </span>
          ))}
          <span className="mx-auto my-1 h-px w-6 bg-white/20" aria-hidden="true" />
          <span className="cb-dock-btn">
            <Settings size={19} strokeWidth={1.6} aria-hidden="true" />
            <span className="cb-tipr">Settings</span>
          </span>
          <button
            type="button"
            className="cb-dock-btn"
            onClick={onTheme}
            aria-label={dark ? "Switch to light" : "Switch to dark"}
          >
            {dark ? (
              <Sun size={19} strokeWidth={1.6} aria-hidden="true" />
            ) : (
              <Moon size={19} strokeWidth={1.6} aria-hidden="true" />
            )}
          </button>
        </div>
      </nav>

      <header className="flex items-center justify-between gap-4 px-4 pt-5 sm:px-6 lg:ps-26 lg:pe-7">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-(--cb-pill) text-[13px] font-bold text-(--cb-on-pill)"
            aria-hidden="true"
          >
            NS
          </span>
          <div className="min-w-0">
            <p className="truncate text-[15px] leading-tight font-semibold">{PARTNER.org}</p>
            <p className="cb-faint truncate text-[12.5px]">
              {PARTNER.motion} · {PARTNER.role}
            </p>
          </div>
        </div>
        <Avatar m={{ initials: initialsOf(PARTNER.user), name: PARTNER.user, hue: 330 }} size={40} />
      </header>

      <main className="min-w-0 px-4 pt-6 pb-16 sm:px-6 lg:ps-26 lg:pe-7">{children}</main>
    </>
  );
}
