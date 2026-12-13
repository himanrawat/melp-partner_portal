"use client";

import { useState } from "react";
import { motion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Clock,
  Hourglass,
  Lightbulb,
  MessageSquare,
  Plus,
  Star,
} from "lucide-react";
import { Avatar } from "../corbel/components/avatar";
import { InfoDot } from "../corbel/components/info-dot";
import { Land } from "../corbel/components/land";
import { Segmented } from "../corbel/components/segmented";
import { Gauge } from "../corbel/dashboard/gauge";
import { Equaliser, MiniBars, MiniRing } from "../corbel/dashboard/kpi-charts";
import { KpiTile } from "../corbel/dashboard/kpi-tile";
import { money, num, pct } from "../corbel/lib/format";
import { EXPO } from "../corbel/lib/motion";
import {
  ACTIONS,
  ACTIVITY,
  CHANNEL_MANAGER,
  DEALS,
  DEALS_TREND,
  EARNINGS,
  KPIS,
  PARTNER,
  RANGES,
  STAGE_DOT,
  STAGE_LABEL,
  TIER,
  WIN_EQ,
  type ActionKind,
  type DealTab,
  type Range,
} from "./data";

const COMPARE: Record<Range, string> = {
  "30d": "vs previous 30 days",
  "90d": "vs previous 3 months",
  "12m": "vs previous 12 months",
};
const KIND: Record<ActionKind, { label: string; Icon: typeof AlertCircle }> = {
  required: { label: "Needs you", Icon: AlertCircle },
  waiting: { label: "Waiting on Melp", Icon: Hourglass },
  recommended: { label: "Recommended", Icon: Lightbulb },
};
const DEAL_TABS: { id: DealTab; label: string }[] = [
  { id: "mine", label: "Registered by you" },
  { id: "shared", label: "Shared by Melp" },
  { id: "starred", label: "Starred" },
];

export function WithData({ toast }: Readonly<{ toast: (t: string) => void }>) {
  const [range, setRange] = useState<Range>("30d");
  const [dealTab, setDealTab] = useState<DealTab>("mine");
  const k = KPIS[range];
  const counts = Object.fromEntries(
    DEAL_TABS.map((t) => [t.id, DEALS.filter((d) => d.tab.includes(t.id)).length]),
  ) as Record<DealTab, number>;
  const deals = DEALS.filter((d) => d.tab.includes(dealTab));
  const maxPaid = Math.max(...EARNINGS.paid);

  return (
    <div className="flex flex-col gap-4">
      {/* 1 · status headline: one sentence that says where things stand */}
      <header className="grid gap-3 pb-2">
        <p className="cb-faint text-xs font-bold tracking-[0.16em] uppercase">{PARTNER.today}</p>
        <h1 className="max-w-4xl text-[clamp(28px,3.6vw,48px)] leading-[1.06] font-semibold tracking-[-0.035em]">
          Two deals need you this week, and <span className="whitespace-nowrap">{money(EARNINGS.eligible)}</span> pays
          out on 1 January.
        </h1>
        <p className="cb-muted text-[14px]">
          Good afternoon, {PARTNER.firstName}. {PARTNER.org} is an {PARTNER.tier} {PARTNER.motion.toLowerCase()}.
        </p>
      </header>

      {/* 2 · toolbar: time range for every widget, refresh note, one red action */}
      <motion.div
        className="flex flex-wrap items-center justify-between gap-2.5"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.15 }}
      >
        <Segmented tabs label="Time range" items={RANGES} value={range} onChange={setRange} />
        <p className="cb-faint flex items-center gap-1.5 text-[12.5px] max-md:hidden">
          <Clock size={15} aria-hidden="true" />
          {PARTNER.refreshed}
        </p>
        <div className="flex gap-2 max-sm:w-full">
          <button type="button" className="cb-btn max-sm:flex-1" onClick={() => toast("Start guide opened")}>
            Start guide
          </button>
          <button
            type="button"
            className="m-btn m-btn-primary max-sm:flex-1"
            onClick={() => toast("Deal registration opened")}
          >
            <Plus size={16} aria-hidden="true" />
            Register a deal
          </button>
        </div>
      </motion.div>

      <div className="@container" role="tabpanel" aria-label={RANGES.find((r) => r.id === range)?.label}>
        <div className="grid grid-cols-12 gap-4 max-sm:gap-3">
          {/* 3 · key figures */}
          <section
            aria-label="Key figures"
            className="col-span-12 grid grid-cols-2 gap-4 max-sm:gap-2.5 @[760px]:grid-cols-4"
          >
            <KpiTile
              i={0}
              tone="sky"
              label="Open deals"
              tip="Registered deals that are with Melp or protected."
              value={k.openDeals}
              format={num}
              delta={k.openD}
              compare={COMPARE[range]}
              more="See deals"
              onMore={() => toast("Deals")}
            >
              <MiniBars values={DEALS_TREND} delay={0.45} />
            </KpiTile>
            <KpiTile
              i={1}
              tone="mint"
              label="Pipeline value"
              tip="First-year value of open and protected deals."
              value={k.pipeline}
              format={money}
              delta={k.pipeD}
              compare={COMPARE[range]}
              more="See deals"
              onMore={() => toast("Deals")}
            >
              <Equaliser values={WIN_EQ} delay={0.45} />
            </KpiTile>
            <KpiTile
              i={2}
              tone="lemon"
              label="Eligible to pay"
              tip="Cleared the refund window and above the USD 100 minimum."
              value={k.eligible}
              format={money}
              delta={k.eligibleD}
              compare={COMPARE[range]}
              more="See earnings"
              onMore={() => toast("Earnings")}
            >
              <MiniRing share={EARNINGS.eligible / (EARNINGS.eligible + EARNINGS.held)} delay={0.45} />
            </KpiTile>
            <KpiTile
              i={3}
              tone="coral"
              label="Win rate"
              tip="Share of decided deals that were won."
              value={k.winRate}
              format={(n) => pct(n, 0)}
              delta={k.winD}
              points
              compare={COMPARE[range]}
              more="See deals"
              onMore={() => toast("Deals")}
            >
              <Equaliser values={WIN_EQ.slice().reverse()} delay={0.45} />
            </KpiTile>
          </section>

          {/* 4 · Action Center: one sentence, one action, owner and due date */}
          <Land i={1} className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-7" label="Action Center">
            <header className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
                Action Center{" "}
                <InfoDot text="Things that need you first, then things waiting on Melp, then suggestions." />
              </h2>
              <span className="cb-faint text-[12.5px]">{ACTIONS.length} items</span>
            </header>
            <ul className="grid">
              {ACTIONS.map((a, i) => {
                const { label, Icon } = KIND[a.kind];
                return (
                  <motion.li
                    key={a.id}
                    className="cb-row -mx-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-2xl border-t border-(--cb-line) px-2 py-3.5 first:border-t-0 sm:grid-cols-[auto_1fr_auto]"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, ease: EXPO, delay: 0.35 + i * 0.06 }}
                  >
                    <span
                      className={`grid h-9 w-9 place-items-center rounded-xl ${a.kind === "required" ? "bg-(--cb-pill) text-(--cb-on-pill)" : "cb-well"}`}
                    >
                      <Icon size={17} strokeWidth={1.6} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="cb-faint mb-0.5 text-[11.5px] font-semibold tracking-[0.08em] uppercase">
                        {label} · {a.owner}
                      </p>
                      <h3 className="text-[14px] font-semibold">{a.title}</h3>
                      <p className="cb-muted mt-0.5 text-[12.5px] leading-relaxed">{a.body}</p>
                    </div>
                    <div className="col-start-2 flex items-center gap-3 sm:col-start-3 sm:row-start-1 sm:flex-col sm:items-end sm:justify-center">
                      <button
                        type="button"
                        className={`cb-btn cb-btn-sm ${a.kind === "required" ? "cb-btn-ink" : ""}`}
                        onClick={() => toast(a.cta)}
                      >
                        {a.cta}
                      </button>
                      <span className="cb-faint flex items-center gap-1 text-[11.5px]">
                        <CalendarClock size={13} aria-hidden="true" />
                        {a.due}
                      </span>
                    </div>
                  </motion.li>
                );
              })}
            </ul>
          </Land>

          {/* 5 · tier progress */}
          <Land
            i={2}
            className="cb-ocean col-span-12 flex flex-col p-5 max-sm:p-4 @[700px]:grid @[700px]:grid-cols-2 @[700px]:items-center @[700px]:gap-x-6 @[1100px]:col-span-5 @[1100px]:flex"
            label="Tier progress"
          >
            <header className="mb-2 flex min-h-8 items-center justify-between gap-2 @[700px]:col-span-2">
              <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
                {TIER.from} → {TIER.to} <InfoDot text="Tiers are reviewed every six months." />
              </h2>
              <span className="cb-muted text-[12.5px]">{TIER.review}</span>
            </header>
            <Gauge
              score={TIER.progress}
              scoreD={4}
              label={`${TIER.progress}% of the way to ${TIER.to}`}
              unit={`% of the way to ${TIER.to}`}
            />
            <ul className="mt-4 grid w-full gap-3">
              {TIER.criteria.map((c, i) => (
                <li key={c.label} className="grid gap-1.5">
                  <p className="flex items-baseline justify-between gap-2 text-[12.5px]">
                    <span className="cb-muted">{c.label}</span>
                    <b className="font-semibold">{c.value}</b>
                  </p>
                  <span className="block h-1.5 overflow-hidden rounded-full bg-(--cb-well)">
                    <motion.span
                      className="block h-full rounded-full bg-(--cb-text)"
                      initial={{ width: 0 }}
                      animate={{ width: `${c.share * 100}%` }}
                      transition={{ duration: 1.2, ease: EXPO, delay: 0.6 + i * 0.1 }}
                    />
                  </span>
                </li>
              ))}
              <li className="cb-muted border-t border-(--cb-line) pt-3 text-[12px]">{TIER.note}</li>
            </ul>
          </Land>

          {/* 6 · deals table */}
          <Land i={3} className="cb-pane col-span-12 p-5 max-sm:p-4" label="Your deals">
            <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
                Your deals <InfoDot text="Protection lasts 90 days from acceptance, with one 30-day extension." />
              </h2>
              <div className="cb-noscroll -m-0.75 max-w-full overflow-x-auto p-0.75">
                <Segmented
                  small
                  tabs
                  label="Deal list"
                  items={DEAL_TABS}
                  value={dealTab}
                  onChange={setDealTab}
                  counts={counts}
                />
              </div>
            </header>
            <div className="cb-scroll overflow-x-auto">
              <table className="w-full min-w-190 text-start text-[13px]">
                <thead>
                  <tr className="cb-faint text-[11.5px] font-semibold tracking-[0.08em] uppercase">
                    <th className="pb-2 text-start font-semibold">Deal</th>
                    <th className="pb-2 text-start font-semibold">Stage</th>
                    <th className="pb-2 text-end font-semibold">First-year value</th>
                    <th className="ps-6 pb-2 text-start font-semibold">Protection</th>
                    <th className="pb-2 text-start font-semibold">Next step</th>
                    <th className="pb-2">
                      <span className="sr-only">Star</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {deals.map((d) => (
                    <tr key={d.id} className="cb-row border-t border-(--cb-line)">
                      <td className="py-3 pe-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            m={{ initials: d.customer.slice(0, 2).toUpperCase(), name: d.customer, hue: d.hue }}
                            size={32}
                          />
                          <div className="min-w-0">
                            <p className="font-semibold">{d.customer}</p>
                            <p className="cb-faint text-[12px]">
                              {d.id} · {d.seats} seats
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pe-3">
                        <span className="inline-flex items-center gap-1.5 font-medium whitespace-nowrap">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ background: STAGE_DOT[d.stage] }}
                            aria-hidden="true"
                          />
                          {STAGE_LABEL[d.stage]}
                        </span>
                      </td>
                      <td className="py-3 pe-3 text-end font-semibold">{money(d.value)}</td>
                      <td className="py-3 ps-6 pe-3">
                        <p className="cb-muted text-[12.5px]">{d.protectionNote}</p>
                        {d.protection && (
                          <span className="mt-1 block h-1 w-28 overflow-hidden rounded-full bg-(--cb-well)">
                            <span
                              className="block h-full rounded-full"
                              style={{
                                width: `${(d.protection.left / d.protection.of) * 100}%`,
                                background: d.stage === "expiring" ? STAGE_DOT.expiring : "var(--cb-text)",
                              }}
                            />
                          </span>
                        )}
                      </td>
                      <td className="cb-muted py-3 pe-3 text-[12.5px]">{d.next}</td>
                      <td className="py-3 text-end">
                        <Star
                          size={15}
                          strokeWidth={1.6}
                          className={d.tab.includes("starred") ? "fill-current" : "cb-faint"}
                          aria-label={d.tab.includes("starred") ? "Starred" : "Not starred"}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold underline decoration-(--cb-line-2) underline-offset-[3px] hover:decoration-current"
              onClick={() => toast("All deals")}
            >
              View all 12 deals <ArrowRight size={14} aria-hidden="true" />
            </button>
          </Land>

          {/* 7 · earnings */}
          <Land i={4} className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-7" label="Earnings">
            <header className="mb-4 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
                Earnings{" "}
                <InfoDot text="Payouts are monthly once the 60-day refund window passes and tax and bank details are verified." />
              </h2>
              <span className="cb-faint text-[12.5px]">{money(EARNINGS.paidYear)} paid this year</span>
            </header>
            <div className="grid gap-4 @[700px]:grid-cols-[1fr_1.3fr]">
              <dl className="grid content-start gap-3">
                <div className="cb-well rounded-2xl p-3.5">
                  <dt className="cb-muted text-[12.5px] font-semibold">Eligible to pay</dt>
                  <dd className="text-[24px] font-semibold tracking-[-0.02em]">{money(EARNINGS.eligible)}</dd>
                  <dd className="cb-faint text-[12px]">{EARNINGS.eligibleNote}</dd>
                </div>
                <div className="rounded-2xl p-3.5 shadow-[inset_0_0_0_1px_var(--cb-line)]">
                  <dt className="cb-muted text-[12.5px] font-semibold">Held</dt>
                  <dd className="text-[24px] font-semibold tracking-[-0.02em]">{money(EARNINGS.held)}</dd>
                  <dd className="cb-faint text-[12px]">{EARNINGS.heldNote}</dd>
                </div>
              </dl>
              <figure className="grid content-end" aria-label="Paid per month, July to December">
                <div className="flex h-42.5 items-end gap-3">
                  {EARNINGS.paid.map((v, i) => {
                    const last = i === EARNINGS.paid.length - 1;
                    return (
                      <div key={EARNINGS.months[i]} className="flex h-full flex-1 flex-col justify-end gap-1.5">
                        <span className="cb-faint text-center text-[11px] font-semibold">{`$${(v / 1000).toFixed(1)}k`}</span>
                        <motion.span
                          className={`block rounded-[10px] ${last ? "cb-lens" : "cb-hatch"}`}
                          initial={{ height: 0 }}
                          animate={{ height: `${(v / maxPaid) * 80}%` }}
                          transition={{ duration: 1, ease: EXPO, delay: 0.5 + i * 0.06 }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex gap-3">
                  {EARNINGS.months.map((m) => (
                    <span key={m} className="cb-faint flex-1 text-center text-[11.5px]">
                      {m}
                    </span>
                  ))}
                </div>
              </figure>
            </div>
          </Land>

          {/* 8 · channel manager and activity */}
          <Land
            i={5}
            className="cb-pane col-span-12 flex flex-col p-5 max-sm:p-4 @[1100px]:col-span-5"
            label="Activity"
          >
            <div className="flex items-center gap-3 rounded-2xl p-3 shadow-[inset_0_0_0_1px_var(--cb-line)]">
              <Avatar m={CHANNEL_MANAGER} size={40} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{CHANNEL_MANAGER.name}</p>
                <p className="cb-faint text-[12px]">{CHANNEL_MANAGER.title}</p>
              </div>
              <button type="button" className="cb-btn cb-btn-sm" onClick={() => toast("Message to Arjun opened")}>
                <MessageSquare size={15} strokeWidth={1.6} aria-hidden="true" />
                Message
              </button>
            </div>
            <h2 className="mt-4 mb-1 text-[15px] font-semibold">Recent activity</h2>
            <ul className="grid">
              {ACTIVITY.map((a) => (
                <li
                  key={a.text}
                  className="flex items-start gap-2.5 border-t border-(--cb-line) py-2.5 first:border-t-0"
                >
                  <Avatar m={a.who} size={28} />
                  <p className="min-w-0 flex-1 text-[12.5px] leading-relaxed">
                    <b className="font-semibold">{a.who.name}</b> <span className="cb-muted">{a.text}</span>
                  </p>
                  <span className="cb-faint text-[11.5px] whitespace-nowrap">{a.ago}</span>
                </li>
              ))}
            </ul>
          </Land>
        </div>
      </div>
    </div>
  );
}
