"use client";

import { useLocale } from "next-intl";
import type { Money, SignedMoney } from "@melp/contracts/draft";
import { formatMoney } from "./money";

/** An exact amount in the reader's locale; the bidi isolate keeps the currency sign with its number in right-to-left text. */
export function Amount({ money }: Readonly<{ money: Money | SignedMoney }>) {
  const locale = useLocale();
  return <bdi className="tabular-nums">{formatMoney(locale, money)}</bdi>;
}
