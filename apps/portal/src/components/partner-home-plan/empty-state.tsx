"use client";

import { motion } from "motion/react";
import { ArrowRight, BookOpen, Check, Circle, Handshake, MessageSquare, Plus, Wallet } from "lucide-react";
import { Avatar } from "../corbel/components/avatar";
import { InfoDot } from "../corbel/components/info-dot";
import { Land } from "../corbel/components/land";
import { MiniRing } from "../corbel/dashboard/kpi-charts";
import { EXPO } from "../corbel/lib/motion";
import { CHANNEL_MANAGER, LEARN, PARTNER, SETUP, TO_ENABLED } from "./data";

/**
 * New partner: no zero-filled tiles. Each card says why it is empty and
 * offers the one step that fills it (PRODUCT.md principle 3).
 */
export function EmptyState({ toast }: Readonly<{ toast: (t: string) => void }>) {
  const done = SETUP.filter((s) => s.done).length;
  const next = SETUP.find((s) => !s.done);
  return (
    <div className="flex flex-col gap-4">
      <header className="grid gap-3 pb-2">
        <p className="cb-faint text-xs font-bold tracking-[0.16em] uppercase">Registered tier · {PARTNER.motion}</p>
        <h1 className="max-w-4xl text-[clamp(28px,3.6vw,48px)] leading-[1.06] font-semibold tracking-[-0.035em]">
          Welcome, {PARTNER.firstName}. {PARTNER.org} is approved.
        </h1>
        <p className="cb-muted max-w-2xl text-[14px]">
          Finish setup so Melp can pay you, then register your first deal when you&apos;re ready.
        </p>
      </header>

      <motion.div
        className="flex flex-wrap items-center justify-end gap-2"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.15 }}
      >
        <button type="button" className="cb-btn" onClick={() => toast("Start guide opened")}>
          Start guide
        </button>
        <button type="button" className="m-btn m-btn-primary" onClick={() => toast("Deal registration opened")}>
          <Plus size={16} aria-hidden="true" />
          Register your first deal
        </button>
      </motion.div>

      <div className="@container">
        <div className="grid grid-cols-12 gap-4 max-sm:gap-3">
          {/* setup checklist: the page's centre of gravity */}
          <Land i={0} className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-7" label="Your partner setup">
            <header className="mb-2 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold tracking-[-0.015em]">Your partner setup</h2>
                <p className="cb-faint text-[12.5px]">
                  {done} of {SETUP.length} done
                </p>
              </div>
              <MiniRing share={done / SETUP.length} delay={0.4} />
            </header>
            <ol className="grid">
              {SETUP.map((s, i) => {
                const isNext = s.id === next?.id;
                return (
                  <motion.li
                    key={s.id}
                    className={`-mx-2 grid grid-cols-[auto_1fr] gap-x-3 rounded-2xl border-t border-(--cb-line) px-2 py-3.5 first:border-t-0 sm:grid-cols-[auto_1fr_auto] ${isNext ? "bg-(--cb-surface-2)" : ""}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, ease: EXPO, delay: 0.3 + i * 0.06 }}
                  >
                    <span
                      className={`mt-0.5 grid h-7 w-7 place-items-center rounded-full ${s.done ? "bg-(--cb-pill) text-(--cb-on-pill)" : "shadow-[inset_0_0_0_1.5px_var(--cb-line-2)]"}`}
                    >
                      {s.done ? (
                        <Check size={15} strokeWidth={2} aria-label="Done" />
                      ) : (
                        <span className="cb-faint text-[12px] font-semibold">{i + 1}</span>
                      )}
                    </span>
                    <div className="min-w-0">
                      <h3
                        className={`text-[14px] font-semibold ${s.done ? "cb-muted line-through decoration-(--cb-line-2)" : ""}`}
                      >
                        {s.title}
                      </h3>
                      <p className="cb-muted mt-0.5 text-[12.5px] leading-relaxed">{s.done ? s.doneNote : s.body}</p>
                    </div>
                    <div className="col-start-2 mt-2 flex items-center gap-3 sm:col-start-3 sm:row-start-1 sm:mt-0 sm:flex-col sm:items-end sm:justify-center">
                      {!s.done && (
                        <button
                          type="button"
                          className={`cb-btn cb-btn-sm ${isNext ? "cb-btn-ink" : ""}`}
                          onClick={() => toast(s.cta)}
                        >
                          {s.cta}
                        </button>
                      )}
                      <span className="cb-faint text-[11.5px]">{s.time}</span>
                    </div>
                  </motion.li>
                );
              })}
            </ol>
          </Land>

          {/* tier path, stated as criteria not a score */}
          <Land
            i={1}
            className="cb-ocean col-span-12 flex flex-col p-5 max-sm:p-4 @[1100px]:col-span-5"
            label="To reach Enabled"
          >
            <header className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
                Registered → Enabled <InfoDot text="Tiers are reviewed every six months." />
              </h2>
              <span className="cb-muted text-[12.5px]">1 of 3 met</span>
            </header>
            <ul className="grid gap-3">
              {TO_ENABLED.map((c) => (
                <li
                  key={c.label}
                  className="flex items-start gap-3 rounded-2xl p-3 shadow-[inset_0_0_0_1px_var(--cb-line)]"
                >
                  {c.met ? (
                    <Check size={18} strokeWidth={1.8} className="mt-0.5 flex-none" aria-label="Met" />
                  ) : (
                    <Circle size={18} strokeWidth={1.6} className="cb-faint mt-0.5 flex-none" aria-label="Not yet" />
                  )}
                  <div>
                    <p className="text-[13.5px] font-semibold">{c.label}</p>
                    <p className="cb-muted text-[12.5px]">{c.body}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="cb-muted mt-auto border-t border-(--cb-line) pt-3 text-[12px]">
              Enabled partners get better terms. Melp shares the figures in your agreement.
            </p>
          </Land>

          {/* empty widgets: explain, then one action */}
          {[
            {
              i: 2,
              Icon: Handshake,
              title: "Your deals",
              body: "No deals yet. Register an opportunity before you pitch it and Melp protects it for 90 days once accepted.",
              cta: "Register a deal",
            },
            {
              i: 3,
              Icon: Wallet,
              title: "Earnings",
              body: "Earnings appear here once a registered deal is won. Nothing to pay yet, and we won't show a zero as your result.",
              cta: "How payouts work",
            },
          ].map((c) => (
            <Land
              key={c.title}
              i={c.i}
              className="cb-pane col-span-12 flex flex-col p-5 max-sm:p-4 @[760px]:col-span-6 @[1100px]:col-span-4"
              label={c.title}
            >
              <span className="cb-well grid h-10 w-10 place-items-center rounded-xl">
                <c.Icon size={19} strokeWidth={1.6} aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-[15px] font-semibold">{c.title}</h2>
              <p className="cb-muted mt-1.5 flex-1 text-[12.5px] leading-relaxed">{c.body}</p>
              <div className="cb-hatch mt-4 h-14 rounded-xl" aria-hidden="true" />
              <button
                type="button"
                className="mt-4 inline-flex items-center gap-1.5 self-start text-[12.5px] font-semibold underline decoration-(--cb-line-2) underline-offset-[3px] hover:decoration-current"
                onClick={() => toast(c.cta)}
              >
                {c.cta} <ArrowRight size={14} aria-hidden="true" />
              </button>
            </Land>
          ))}

          <Land
            i={4}
            className="cb-pane col-span-12 flex flex-col p-5 max-sm:p-4 @[1100px]:col-span-4"
            label="Learn how the program works"
          >
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              <BookOpen size={17} strokeWidth={1.6} aria-hidden="true" />
              Learn how the program works
            </h2>
            <ul className="mt-2 grid">
              {LEARN.map((l) => (
                <li key={l} className="border-t border-(--cb-line) first:border-t-0">
                  <button
                    type="button"
                    className="cb-row -mx-2 flex w-[calc(100%+16px)] items-center justify-between gap-3 rounded-xl px-2 py-2.5 text-start text-[13px] font-medium"
                    onClick={() => toast(l)}
                  >
                    {l}
                    <ArrowRight size={14} className="flex-none" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-auto flex items-center gap-3 border-t border-(--cb-line) pt-3">
              <Avatar m={CHANNEL_MANAGER} size={36} />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold">{CHANNEL_MANAGER.name}</p>
                <p className="cb-faint text-[11.5px]">{CHANNEL_MANAGER.title}</p>
              </div>
              <button type="button" className="cb-btn cb-btn-sm" onClick={() => toast("Message to Arjun opened")}>
                <MessageSquare size={15} strokeWidth={1.6} aria-hidden="true" />
                Ask
              </button>
            </div>
          </Land>
        </div>
      </div>
    </div>
  );
}
