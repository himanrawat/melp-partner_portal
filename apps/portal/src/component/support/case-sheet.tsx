"use client";

import { useState } from "react";
import { Check, Clock, Hand } from "lucide-react";
import { useTranslations } from "next-intl";
import type { SupportCase, SupportContact, SupportMessage } from "@melp/contracts/draft";
import { Sheet } from "../../components/corbel/components/sheet";
import { useDateFormat } from "../format/use-date-format";
import { caseSteps, type Step } from "./support-model";
import { StatusDot } from "./support-parts";

type Props = Readonly<{
  /** The case shown, or null when the sheet is closed. */
  item: SupportCase | null;
  contact: SupportContact;
  onClose: () => void;
}>;

/** One case in the Corbel side sheet: where it stands, what Melp needs, and every message. */
export function CaseSheet({ item, contact, onClose }: Props) {
  const t = useTranslations("Support");
  const tCommon = useTranslations("Common");
  /* hold the last case so the sheet keeps its content while it slides away */
  const [held, setHeld] = useState<SupportCase | null>(item);
  if (item !== null && item !== held) setHeld(item);
  const c = item ?? held;
  const footer = (
    <button type="button" className="m-btn" onClick={onClose}>
      {t("done")}
    </button>
  );
  return (
    <Sheet
      open={item !== null}
      onClose={onClose}
      title={c?.subject ?? t("caseTitle")}
      closeLabel={tCommon("close")}
      footer={footer}
    >
      {c && <SheetBody item={c} contact={contact} />}
    </Sheet>
  );
}

function SheetBody({ item, contact }: Readonly<{ item: SupportCase; contact: SupportContact }>) {
  const t = useTranslations("Support");
  const fmt = useDateFormat();
  return (
    <>
      <div className="cb-faint flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
        <StatusDot status={item.status} />
        <bdi>{item.reference}</bdi>
        <span>{t(`topic_${item.topic}`)}</span>
        <time dateTime={item.createdAt}>{t("openedOn", { date: fmt.day(item.createdAt) })}</time>
      </div>
      <Stepper steps={caseSteps(item.status)} />
      <NextStep item={item} contact={contact} />
      <section className="grid gap-3 border-t border-(--cb-line) pt-4" aria-labelledby="support-sheet-messages">
        <h3 id="support-sheet-messages" className="text-[15px] font-semibold">
          {t("messagesTitle", { count: item.messages.length })}
        </h3>
        <ol className="grid gap-3">
          {item.messages.map((m) => (
            <Message key={m.id} message={m} />
          ))}
        </ol>
      </section>
    </>
  );
}

/** What happens next, in words: Melp's turn, the partner's turn, or how to reopen. */
function NextStep({ item, contact }: Readonly<{ item: SupportCase; contact: SupportContact }>) {
  const t = useTranslations("Support");
  const email = (
    <a href={`mailto:${contact.email}`} className="w-fit font-semibold underline underline-offset-2" dir="ltr">
      {contact.email}
    </a>
  );
  switch (item.status) {
    case "waiting_on_partner":
      return (
        <div className="m-alert text-[13px]" data-tone="info">
          <Hand size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none" />
          <div className="grid gap-1">
            <p>{t("next_waiting", { ref: item.reference })}</p>
            {email}
          </div>
        </div>
      );
    case "resolved":
      return (
        <div className="cb-muted grid gap-1 text-[13px] leading-relaxed">
          <p>{t("next_resolved", { ref: item.reference })}</p>
          {email}
        </div>
      );
    case "closed":
      return <p className="cb-muted text-[13px] leading-relaxed">{t("next_closed")}</p>;
    default:
      return (
        <p className="cb-muted text-[13px] leading-relaxed">
          {contact.firstReplyHours === null
            ? t("next_withMelp")
            : t("next_withMelpTarget", { hours: contact.firstReplyHours })}
        </p>
      );
  }
}

const STEP_ICON = { done: Check, current: Clock, action: Hand } as const;

/** The case's steps in words, drawn like the Corbel order stepper. */
function Stepper({ steps }: Readonly<{ steps: readonly Step[] }>) {
  const t = useTranslations("Support");
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label={t("stepsLabel")}>
      {steps.map((step, i) => {
        const Icon = step.state === "waiting" ? null : STEP_ICON[step.state];
        const strong = step.state !== "waiting";
        return (
          <li
            key={step.id}
            className="grid justify-items-center gap-1.5 text-center"
            aria-current={step.state === "current" || step.state === "action" ? "step" : undefined}
          >
            <span
              className={`grid h-7 w-7 place-items-center rounded-full text-[11px] font-bold ${strong ? "bg-(--cb-pill) text-(--cb-on-pill)" : "cb-faint bg-(--cb-surface) shadow-[inset_0_0_0_1.5px_var(--cb-line-2)]"}`}
              aria-hidden="true"
            >
              {Icon ? <Icon size={14} strokeWidth={2.4} /> : i + 1}
            </span>
            <span className="text-[11.5px] font-semibold">{t(`step_${step.id}`)}</span>
            <span className="cb-faint text-[11px]">{t(`stepState_${step.state}`)}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** One message: who sent it (the partner's side or Melp), when, and the text as written. */
function Message({ message }: Readonly<{ message: SupportMessage }>) {
  const t = useTranslations("Support");
  const fmt = useDateFormat();
  const melp = message.from === "melp";
  return (
    <li
      className={`grid gap-1.5 rounded-2xl p-3.5 ${melp ? "bg-(--cb-surface-2)" : "shadow-[inset_0_0_0_1px_var(--cb-line)]"}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[12.5px]">
        <span className="font-semibold">
          <bdi>{message.authorName}</bdi>
          <span className="cb-faint font-normal"> · {t(melp ? "fromMelp" : "fromYou")}</span>
        </span>
        <time dateTime={message.sentAt} className="cb-faint text-[12px]">
          {fmt.moment(message.sentAt)}
        </time>
      </div>
      <p className="text-[13px] leading-relaxed wrap-break-word whitespace-pre-wrap" dir="auto">
        {message.body}
      </p>
    </li>
  );
}
