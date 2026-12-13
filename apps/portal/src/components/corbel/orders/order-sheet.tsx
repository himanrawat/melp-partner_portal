"use client";

import { useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Globe, Store } from "lucide-react";
import { Sheet } from "../components/sheet";
import { FLOW, Order, STATUS_DOT, STATUS_LABEL, orderTotal, shippingOf, subtotal } from "../data/orders";
import { initialsOf, money2, relTime } from "../lib/format";
import { BACK, EXPO } from "../lib/motion";
import { StatusDot } from "./status-dot";

export function OrderSheet({
  order,
  onClose,
  onAdvance,
}: Readonly<{ order: Order | null; onClose: () => void; onAdvance: (id: string) => void }>) {
  const [held, setHeld] = useState<Order | null>(order);
  /* hold the last order so the sheet keeps its content while it closes */
  if (order && order !== held) setHeld(order);
  const o = order ?? held;
  const reach = o ? FLOW.indexOf(o.status) : 0;
  const next = o ? FLOW[reach + 1] : undefined;
  return (
    <Sheet
      open={!!order}
      onClose={onClose}
      title={o ? `Order ${o.id}` : "Order"}
      footer={
        o &&
        (next ? (
          <button type="button" className="cb-btn cb-btn-ink" onClick={() => onAdvance(o.id)}>
            Mark as {STATUS_LABEL[next].toLowerCase()}
          </button>
        ) : (
          <button type="button" className="cb-btn cb-btn-ink" onClick={onClose}>
            Done
          </button>
        ))
      }
    >
      {o && (
        <>
          <div className="cb-faint flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
            <StatusDot s={o.status} />
            <span>Placed {relTime(o.placed)}</span>
            <span className="inline-flex items-center gap-1.5">
              {o.channel === "online" ? <Globe size={14} aria-hidden="true" /> : <Store size={14} aria-hidden="true" />}
              {o.channel === "online" ? "Online" : "In store"}
            </span>
          </div>
          {/* the stepper: its line grows to the current step */}
          <ol
            className="relative m-0 grid list-none grid-cols-5 p-0"
            aria-label={`Fulfilment: ${STATUS_LABEL[o.status]}`}
          >
            <span className="cb-well absolute top-3.25 right-[10%] left-[10%] h-0.75 rounded-full" aria-hidden="true">
              <motion.span
                className="block h-full origin-left rounded-full bg-(--cb-primary)"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: reach / 4 }}
                transition={{ duration: 0.8, ease: EXPO, delay: 0.25 }}
              />
            </span>
            {FLOW.map((s, i) => {
              const done = i <= reach;
              return (
                <li
                  key={s}
                  className="relative grid justify-items-center gap-1.5 text-center"
                  aria-current={i === reach ? "step" : undefined}
                >
                  <motion.span
                    className={`grid h-7 w-7 place-items-center rounded-full text-[11px] font-bold ${done ? "bg-(--cb-pill) text-(--cb-on-pill)" : "cb-faint bg-(--cb-surface) shadow-[inset_0_0_0_1.5px_var(--cb-line-2)]"}`}
                    initial={false}
                    animate={{ scale: i === reach ? [0.7, 1.12, 1] : 1 }}
                    transition={{ duration: 0.6, ease: BACK, delay: 0.25 + i * 0.08 }}
                  >
                    {done ? <Check size={14} strokeWidth={2.6} aria-hidden="true" /> : i + 1}
                  </motion.span>
                  <span className={`text-[11px] ${i === reach ? "font-semibold" : "cb-faint"}`}>{STATUS_LABEL[s]}</span>
                </li>
              );
            })}
          </ol>
          <section className="grid gap-3 border-t border-(--cb-line) pt-4.5" aria-label="Items">
            <h3 className="text-[15px] font-semibold">Items</h3>
            <ul className="m-0 grid list-none gap-3 p-0">
              {o.lines.map((l) => (
                <li key={l.name} className="flex items-center gap-3">
                  <span
                    className="cb-thumb h-10 w-10 rounded-xl text-[13px]"
                    style={{ ["--h" as string]: String(l.hue) } as CSSProperties}
                    aria-hidden="true"
                  >
                    {initialsOf(l.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate font-semibold">{l.name}</b>
                    <small className="cb-faint text-xs">
                      {l.qty} × {money2(l.price)}
                    </small>
                  </span>
                  <b className="font-semibold">{money2(l.qty * l.price)}</b>
                </li>
              ))}
            </ul>
            <dl className="m-0 grid gap-1.5 text-[13.5px]">
              <div className="cb-muted flex justify-between">
                <dt>Subtotal</dt>
                <dd className="m-0">{money2(subtotal(o))}</dd>
              </div>
              <div className="cb-muted flex justify-between">
                <dt>Shipping</dt>
                <dd className="m-0">{shippingOf(o) ? money2(shippingOf(o)) : "Free"}</dd>
              </div>
              <div className="flex justify-between border-t border-dashed border-(--cb-line-2) pt-2 text-[15px] font-semibold">
                <dt>Total</dt>
                <dd className="m-0">{money2(orderTotal(o))}</dd>
              </div>
            </dl>
          </section>
          <section className="grid grid-cols-2 gap-3" aria-label="Delivery and payment">
            <div className="cb-well rounded-[14px] p-3.5">
              <h3 className="cb-faint mb-1 text-xs font-semibold">{o.channel === "store" ? "Pickup" : "Ship to"}</h3>
              <p className="text-[13px]">
                {o.customer}
                <br />
                {o.address}
              </p>
            </div>
            <div className="cb-well rounded-[14px] p-3.5">
              <h3 className="cb-faint mb-1 text-xs font-semibold">Payment</h3>
              <p className="text-[13px]">
                {o.payment}
                <br />
                <span className="cb-muted">{o.status === "pending" ? "Authorised, not captured" : "Captured"}</span>
              </p>
            </div>
          </section>
          <section className="grid gap-3 border-t border-(--cb-line) pt-4.5" aria-label="Activity">
            <h3 className="text-[15px] font-semibold">Activity</h3>
            <ol className="m-0 grid list-none gap-3 p-0">
              <AnimatePresence initial={false}>
                {[...o.history].reverse().map((h) => (
                  <motion.li
                    key={h.status}
                    layout
                    className="flex gap-3"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <span
                      className="mt-1.5 h-2 w-2 flex-none rounded-full"
                      style={{ background: STATUS_DOT[h.status] }}
                      aria-hidden="true"
                    />
                    <span className="grid">
                      <b className="text-[13.5px] font-semibold">
                        {h.status === "pending" ? "Order placed" : `Marked as ${STATUS_LABEL[h.status].toLowerCase()}`}
                      </b>
                      <small className="cb-faint text-xs">
                        {relTime(h.ago)} · {h.by}
                      </small>
                    </span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
          </section>
        </>
      )}
    </Sheet>
  );
}
