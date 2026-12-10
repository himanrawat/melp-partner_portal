"use client";

import { OrderStatus, STATUS_DOT, STATUS_LABEL } from "../data/orders";

export function StatusDot({ s }: Readonly<{ s: OrderStatus }>) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px] font-medium">
      <span className="h-2 w-2 rounded-full" style={{ background: STATUS_DOT[s] }} aria-hidden="true" />
      {STATUS_LABEL[s]}
    </span>
  );
}
