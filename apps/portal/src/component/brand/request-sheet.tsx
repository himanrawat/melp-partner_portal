"use client";

import { useState, type ReactNode } from "react";
import { Check, CircleAlert, Clock, Megaphone, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { BrandDecision, BrandRequest, BrandRequestStatus, BrandRevocation } from "@melp/contracts/draft";
import { Sheet } from "../../components/corbel/components/sheet";
import { useDateFormat } from "../format/use-date-format";
import { useLocalDay } from "./use-local-day";
import { reviewSteps, stopUseState, type Step, type StopUse } from "./brand-model";
import { Fact, StatusDot } from "./brand-parts";

type Props = Readonly<{
  /** Where focus goes once the sheet has closed: see useReturnFocus. */
  returnFocusTo?: () => string | false | null;
  /** The request shown, or null when the sheet is closed. */
  request: BrandRequest | null;
  onClose: () => void;
  /** Opens the request form prefilled from this request, to send a revision. */
  onRevise: (request: BrandRequest) => void;
  /** Access ended: the sheet empties at once instead of keeping the request on screen while it slides away. */
  cleared?: boolean;
}>;

/** One request in the Corbel side sheet: status, review steps, Melp's decision, any stop-use notice and history. */
export function RequestSheet({ returnFocusTo, request, onClose, onRevise, cleared = false }: Props) {
  const t = useTranslations("Brand");
  const tCommon = useTranslations("Common");
  /* hold the last request so the sheet keeps its content while it slides away */
  const [held, setHeld] = useState<BrandRequest | null>(request);
  if (request !== null && request !== held) setHeld(request);
  const r = cleared ? null : (request ?? held);
  let footer: ReactNode;
  if (r?.canRevise) {
    footer = (
      <button type="button" className="m-btn m-btn-ink" onClick={() => onRevise(r)}>
        {t("revise")}
      </button>
    );
  } else if (r) {
    footer = (
      <button type="button" className="m-btn" onClick={onClose}>
        {t("done")}
      </button>
    );
  }
  return (
    <Sheet
      open={request !== null}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
      title={r?.assetName ?? t("requestTitle")}
      closeLabel={tCommon("close")}
      footer={footer}
    >
      {r && <SheetBody request={r} />}
    </Sheet>
  );
}

function SheetBody({ request }: Readonly<{ request: BrandRequest }>) {
  const t = useTranslations("Brand");
  const fmt = useDateFormat();
  return (
    <>
      <div className="cb-faint flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
        <StatusDot status={request.status} />
        <span dir="auto">{request.reference}</span>
        <time dateTime={request.submittedAt}>{t("submittedOn", { date: fmt.day(request.submittedAt) })}</time>
      </div>
      {request.revocation && <StopUseNotice revocation={request.revocation} />}
      <Stepper steps={reviewSteps(request)} status={request.status} />
      <DecisionNote decision={request.decision} />
      <section className="grid gap-1 border-t border-(--cb-line) pt-4" aria-labelledby="brand-sheet-use">
        <h3 id="brand-sheet-use" className="text-[15px] font-semibold">
          {t("useTitle")}
        </h3>
        <dl className="grid">
          <Fact label={t("field_channel")}>{t(`channel_${request.channel}`)}</Fact>
          <Fact label={t("field_description")}>{request.description}</Fact>
          <Fact label={t("field_publishOn")}>
            {request.publishOn === null ? t("noPublishDay") : fmt.calendarDay(request.publishOn)}
          </Fact>
        </dl>
        {request.channel === "paid_ads" && (
          <p className="m-alert mt-2 text-[12.5px]" data-tone="info">
            <Megaphone size={16} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none" />
            <span>{t("adsNotice")}</span>
          </p>
        )}
      </section>
      <History request={request} />
    </>
  );
}

/** The stop-use deadline after a revocation: the day, how long is left, and Melp's reason. */
function StopUseNotice({ revocation }: Readonly<{ revocation: BrandRevocation }>) {
  const t = useTranslations("Brand");
  const fmt = useDateFormat();
  const today = useLocalDay();
  const date = fmt.calendarDay(revocation.stopUseBy);
  const deadline = deadlineText({ state: today === null ? null : stopUseState(revocation, today), date, t });
  return (
    <div className="m-alert grid gap-1 text-[13px]" data-tone="error">
      <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
      <div className="grid gap-1">
        <p className="font-semibold">{deadline}</p>
        <p dir="auto">{revocation.reason}</p>
        <p className="cb-muted text-[12px]">{t("revokedBy", { name: revocation.revokedBy })}</p>
        <p className="cb-muted text-[12px]">{t("stopUseRule")}</p>
      </div>
    </div>
  );
}

/** The deadline in words: days left once the member's own day is known, the day alone before then. */
function deadlineText({
  state,
  date,
  t,
}: Readonly<{ state: StopUse | null; date: string; t: ReturnType<typeof useTranslations<"Brand">> }>): string {
  if (state === null) return t("stopUseByShort", { date });
  return state.kind === "passed" ? t("stopUsePassed", { date }) : t("stopUseBy", { date, count: state.daysLeft });
}

const STEP_ICON = { done: Check, blocked: X, current: Clock } as const;

/**
 * The review steps in words, drawn like the Corbel order stepper. A blocked
 * decision names what happened (changes requested, declined, stop use).
 */
function Stepper({ steps, status }: Readonly<{ steps: readonly Step[]; status: BrandRequestStatus }>) {
  const t = useTranslations("Brand");
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label={t("stepsLabel")}>
      {steps.map((step, i) => {
        const Icon = step.state === "waiting" ? null : STEP_ICON[step.state];
        const strong = step.state === "done" || step.state === "current";
        return (
          <li
            key={step.id}
            className="grid justify-items-center gap-1.5 text-center"
            aria-current={step.state === "current" ? "step" : undefined}
          >
            <span
              className={`grid h-7 w-7 place-items-center rounded-full text-[11px] font-bold ${strong ? "bg-(--cb-pill) text-(--cb-on-pill)" : "cb-faint bg-(--cb-surface) shadow-[inset_0_0_0_1.5px_var(--cb-line-2)]"}`}
              aria-hidden="true"
            >
              {Icon ? <Icon size={14} strokeWidth={2.4} /> : i + 1}
            </span>
            <span className="text-[11.5px] font-semibold">{t(`step_${step.id}`)}</span>
            <span className="cb-faint text-[11px]">
              {step.state === "blocked" ? t(`status_${status}`) : t(`stepState_${step.state}`)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Melp's decision in words, with its note and the written approval reference. */
function DecisionNote({ decision }: Readonly<{ decision: BrandDecision }>) {
  const t = useTranslations("Brand");
  const fmt = useDateFormat();
  if (decision.state === "waiting") {
    return <p className="cb-muted text-[13px] leading-relaxed">{t("decision_waiting")}</p>;
  }
  return (
    <section
      className="grid gap-1.5 rounded-2xl p-4 shadow-[inset_0_0_0_1px_var(--cb-line)]"
      aria-labelledby="brand-sheet-decision"
    >
      <h3 id="brand-sheet-decision" className="text-[14px] font-semibold">
        {t(`decision_${decision.state}`)}
      </h3>
      <p className="cb-faint flex flex-wrap gap-x-2 text-[12px]">
        <span>{t("decidedBy", { name: decision.decidedBy })}</span>
        <time dateTime={decision.decidedAt}>{t("decidedOn", { date: fmt.moment(decision.decidedAt) })}</time>
      </p>
      {decision.note !== null && (
        <p className="text-[13px] leading-relaxed" dir="auto">
          {decision.note}
        </p>
      )}
      {decision.state === "approved" && (
        <p className="cb-muted text-[12.5px]">{t("approvalRef", { ref: decision.approvalRef })}</p>
      )}
    </section>
  );
}

/** The audited history, oldest first. */
function History({ request }: Readonly<{ request: BrandRequest }>) {
  const t = useTranslations("Brand");
  const fmt = useDateFormat();
  return (
    <section className="grid gap-2 border-t border-(--cb-line) pt-4" aria-labelledby="brand-sheet-history">
      <h3 id="brand-sheet-history" className="text-[15px] font-semibold">
        {t("historyTitle")}
      </h3>
      <ol className="grid gap-2.5">
        {request.history.map((event) => (
          <li key={event.id} className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="font-medium">{t(`event_${event.kind}`)}</span>
            <time dateTime={event.at} className="cb-faint text-[12px] whitespace-nowrap">
              {fmt.moment(event.at)}
            </time>
          </li>
        ))}
      </ol>
    </section>
  );
}
