"use client";

import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Globe, Search, Store } from "lucide-react";
import { Avatar } from "../components/avatar";
import { Count } from "../components/count";
import { Land } from "../components/land";
import { Segmented } from "../components/segmented";
import { Channel, FLOW, Order, OrderStatus, STATUS_LABEL, isOpen, itemsOf, orderTotal } from "../data/orders";
import { initialsOf, money, money2, num, relTime } from "../lib/format";
import { EXPO } from "../lib/motion";
import { StatusDot } from "./status-dot";

export type OrderTab = "all" | OrderStatus;
export const ORDER_TABS: { id: OrderTab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "paid", label: "Paid" },
  { id: "packed", label: "Packed" },
  { id: "shipped", label: "Shipped" },
  { id: "delivered", label: "Delivered" },
];

export function OrdersView({ orders, onOpen }: Readonly<{ orders: readonly Order[]; onOpen: (id: string) => void }>) {
  const [tab, setTab] = useState<OrderTab>("all");
  const [ch, setCh] = useState<"all" | Channel>("all");
  const [q, setQ] = useState("");
  const counts = useMemo(() => {
    const c: Partial<Record<OrderTab, number>> = { all: orders.length };
    FLOW.forEach((s) => {
      c[s] = orders.filter((o) => o.status === s).length;
    });
    return c;
  }, [orders]);
  const shown = orders.filter(
    (o) =>
      (tab === "all" || o.status === tab) &&
      (ch === "all" || o.channel === ch) &&
      (!q.trim() || `${o.id} ${o.customer} ${o.city}`.toLowerCase().includes(q.trim().toLowerCase().replace(/^#/, ""))),
  );
  const open = orders.filter(isOpen);
  const week = orders.filter((o) => o.placed < 7 * 1440);
  const weekRev = week.reduce((s, o) => s + orderTotal(o), 0);
  const stats = [
    {
      label: "Open orders",
      value: open.length,
      f: num,
      meta: `${money(open.reduce((s, o) => s + orderTotal(o), 0))} waiting to ship`,
    },
    {
      label: "Ready to ship",
      value: orders.filter((o) => o.status === "packed").length,
      f: num,
      meta: "Packed and labelled",
    },
    { label: "Sales, last 7 days", value: weekRev, f: money, meta: `${week.length} orders` },
    { label: "Average order", value: weekRev / Math.max(1, week.length), f: money2, meta: "Online and in store" },
  ];
  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Order figures" className="grid grid-cols-2 gap-4 max-sm:gap-2.5 xl:grid-cols-4">
        {stats.map((s, i) => (
          <motion.div
            key={s.label}
            className={`${i === 0 ? "cb-tile cb-sky" : "cb-pane"} grid min-w-0 content-start gap-1.5 rounded-[22px] px-5 py-4.5 max-sm:p-4`}
            initial={{ opacity: 0, y: 26, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.9, ease: EXPO, delay: 0.1 + i * 0.07 }}
          >
            <p className="cb-muted text-[12.5px] font-semibold">{s.label}</p>
            <p className="text-[26px] leading-[1.1] font-semibold tracking-tight max-sm:text-[22px]">
              <Count value={s.value} format={s.f} duration={1.1} delay={0.3} />
            </p>
            <p className="cb-faint truncate text-[12.5px]">{s.meta}</p>
          </motion.div>
        ))}
      </section>

      <motion.div
        className="grid gap-3"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.3 }}
      >
        <div className="cb-noscroll -m-0.75 overflow-x-auto p-0.75">
          <div className="min-w-max">
            <Segmented tabs label="Order status" items={ORDER_TABS} value={tab} onChange={setTab} counts={counts} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <fieldset className="flex min-w-0 flex-wrap gap-1.5">
            <legend className="sr-only">Channel</legend>
            {(
              [
                ["all", "All channels"],
                ["online", "Online"],
                ["store", "In store"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={ch === id}
                onClick={() => setCh(id)}
                className={`h-8 rounded-full px-3.25 text-[12.5px] font-semibold transition-colors ${ch === id ? "bg-(--cb-pill) text-(--cb-on-pill)" : "cb-muted bg-(--cb-glass-2) shadow-[inset_0_0_0_1px_var(--cb-line)] hover:text-(--cb-text)"}`}
              >
                {label}
              </button>
            ))}
          </fieldset>
          <label className="relative ml-auto min-w-0 flex-[1_1_220px] sm:max-w-[320px]">
            <span className="sr-only">Search orders</span>
            <Search
              size={16}
              className="cb-faint pointer-events-none absolute top-1/2 left-3.25 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              className="cb-input rounded-full pl-9 max-md:text-base"
              placeholder="Order, customer or city"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
        </div>
      </motion.div>

      <Land i={4} className="cb-pane overflow-hidden" label="Orders">
        <div className="cb-scroll overflow-x-auto">
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="cb-muted bg-(--cb-surface-2) text-left text-xs">
                <th
                  scope="col"
                  className="border-b border-(--cb-line) py-2.5 pr-3.5 pl-5 font-semibold whitespace-nowrap max-sm:pl-4"
                >
                  Order
                </th>
                <th scope="col" className="border-b border-(--cb-line) px-3.5 py-2.5 font-semibold whitespace-nowrap">
                  Customer
                </th>
                <th
                  scope="col"
                  className="border-b border-(--cb-line) px-3.5 py-2.5 font-semibold whitespace-nowrap max-md:hidden"
                >
                  Placed
                </th>
                <th
                  scope="col"
                  className="border-b border-(--cb-line) px-3.5 py-2.5 font-semibold whitespace-nowrap max-lg:hidden"
                >
                  Channel
                </th>
                <th
                  scope="col"
                  className="border-b border-(--cb-line) px-3.5 py-2.5 text-right font-semibold whitespace-nowrap max-md:hidden"
                >
                  Items
                </th>
                <th
                  scope="col"
                  className="border-b border-(--cb-line) px-3.5 py-2.5 text-right font-semibold whitespace-nowrap"
                >
                  Total
                </th>
                <th
                  scope="col"
                  className="border-b border-(--cb-line) py-2.5 pr-5 pl-3.5 font-semibold whitespace-nowrap max-sm:hidden"
                >
                  Status
                </th>
              </tr>
            </thead>
            <tbody key={`${tab}-${ch}`}>
              {shown.map((o, i) => (
                <motion.tr
                  key={o.id}
                  tabIndex={0}
                  aria-label={`Order ${o.id}, ${o.customer}, ${STATUS_LABEL[o.status]}`}
                  onClick={() => onOpen(o.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onOpen(o.id);
                    }
                  }}
                  className="cb-row cursor-pointer border-b border-(--cb-line) last:border-b-0 focus-visible:-outline-offset-2"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1], delay: Math.min(i, 10) * 0.035 + 0.1 }}
                >
                  <td className="h-13 py-1.5 pr-3.5 pl-5 font-semibold tracking-[.01em] whitespace-nowrap max-sm:pl-4">
                    {o.id}
                  </td>
                  <td className="px-3.5 py-1.5 whitespace-nowrap">
                    <span className="flex items-center gap-2.5 leading-[1.3]">
                      <Avatar m={{ initials: initialsOf(o.customer), name: o.customer, hue: o.hue }} size={28} />
                      <span className="min-w-0">
                        <b className="block font-semibold">{o.customer}</b>
                        <small className="cb-faint block text-xs">{o.city}</small>
                      </span>
                    </span>
                  </td>
                  <td className="cb-muted px-3.5 py-1.5 whitespace-nowrap max-md:hidden">{relTime(o.placed)}</td>
                  <td className="px-3.5 py-1.5 whitespace-nowrap max-lg:hidden">
                    <span className="cb-muted inline-flex items-center gap-1.5">
                      {o.channel === "online" ? (
                        <Globe size={15} aria-hidden="true" />
                      ) : (
                        <Store size={15} aria-hidden="true" />
                      )}
                      {o.channel === "online" ? "Online" : "In store"}
                    </span>
                  </td>
                  <td className="px-3.5 py-1.5 text-right whitespace-nowrap max-md:hidden">{itemsOf(o)}</td>
                  <td className="px-3.5 py-1.5 text-right font-semibold whitespace-nowrap">
                    {money2(orderTotal(o))}
                    <span className="block text-left sm:hidden">
                      <StatusDot s={o.status} />
                    </span>
                  </td>
                  <td className="py-1.5 pr-5 pl-3.5 whitespace-nowrap max-sm:hidden">
                    <StatusDot s={o.status} />
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
          {!shown.length && (
            <div className="cb-muted grid place-items-center gap-1.5 px-4 py-14 text-center">
              <b className="font-semibold text-(--cb-text)">No orders here</b>
              <span>Try another status or clear the search.</span>
            </div>
          )}
        </div>
      </Land>
    </div>
  );
}
