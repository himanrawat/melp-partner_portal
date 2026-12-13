"use client";

import { useEffect, useId, useRef, useState, type SubmitEvent } from "react";
import { Check, CircleAlert, Clock3, Download, Minus, RotateCw, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { QuoteReplyRequestSchema, type QuoteDetail } from "@melp/contracts/draft";
import { Land } from "../../components/corbel/components/land";
import { Link } from "../../i18n/navigation";
import { useDateFormat } from "../format/use-date-format";
import { nextAction, progressSteps, type FailureKey, type Step, type StepState } from "./quotes-model";
import { Amount, BackButton, DETAIL_HEADING, Fact, Problem, StatusBadge } from "./quotes-parts";
import { ScrollRegion } from "../layout/scroll-region";
import { formatBasisPoints } from "../format/percent";

const ACTIVITY_HEADING = "quote-activity";

export type DetailAction = "reply" | "withdraw" | "retryDocument";

export type DetailProps = Readonly<{
  quote: QuoteDetail;
  busy: DetailAction | null;
  problem: Readonly<{ action: DetailAction; failure: FailureKey }> | null;
  /** The last refresh could not reach the API: the copy may be out of date, so its actions wait for a refresh. */
  stale: boolean;
  /** A fresh read is on its way: the copy's actions and document link wait until it confirms them. */
  checking: boolean;
  onRefresh: () => void;
  onBack: () => void;
  /** Sends the answer finance asked for; resolves true once the API accepted it. */
  onReply: (note: string) => Promise<boolean>;
  onWithdraw: () => void;
  onRetryDocument: () => void;
  /** The reply typed for this quote: the page keeps it, so a refresh or a failed send does not lose it. */
  replyDraft: string;
  onReplyDraft: (note: string) => void;
}>;

/** Whether the control an action's failure belongs to is on screen; otherwise the failure is shown above the detail. */
function controlShown(quote: QuoteDetail, action: DetailAction): boolean {
  switch (action) {
    case "reply":
      return quote.actions.reply;
    case "withdraw":
      return quote.actions.withdraw;
    case "retryDocument":
      // shown in the document step; a ready document shows its link, not the retry control or its failure
      return quote.document.state !== "ready" && progressSteps(quote).some((s) => s.id === "document");
    default:
      return true;
  }
}

export function QuoteDetailView({
  quote,
  busy,
  problem,
  stale,
  checking,
  onRefresh,
  onBack,
  onReply,
  onWithdraw,
  onRetryDocument,
  replyDraft,
  onReplyDraft,
}: DetailProps) {
  const t = useTranslations("Quotes");
  const fmt = useDateFormat();
  const [replySent, setReplySent] = useState(false);
  const problemFor = (action: DetailAction) => (problem?.action === action ? problem.failure : null);
  // a failure whose control went away (the quote changed meanwhile) must not disappear with it
  const orphan = problem !== null && !controlShown(quote, problem.action) ? problem.failure : null;
  /*
   * While any request for this quote is sending, or the copy is stale, every
   * action on it is blocked: its buttons stay focusable (aria-disabled, not
   * disabled, so keyboard focus is not lost) and a press is ignored here.
   */
  const unconfirmed = stale || checking;
  const blocked = busy !== null || unconfirmed;
  const idle = (run: () => void) => () => {
    if (!blocked) run();
  };
  // focus moves after a reply only while this quote is still shown: an answer arriving after leaving must not move focus
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);
  const reply = async (note: string) => {
    if (blocked) return false;
    const sent = await onReply(note);
    if (!shown.current) return sent;
    setReplySent(sent);
    if (sent) {
      requestAnimationFrame(() => {
        if (shown.current) document.getElementById(ACTIVITY_HEADING)?.focus();
      });
    }
    return sent;
  };

  return (
    <div className="grid gap-4 max-sm:gap-3">
      <BackButton onBack={onBack} />
      {stale && <StaleNote onRefresh={onRefresh} />}
      {orphan && <Problem failure={orphan} change />}
      <Land
        immediate
        className="cb-pane grid gap-3 p-5 sm:p-6"
        aria-labelledby={DETAIL_HEADING}
        aria-busy={checking || undefined}
      >
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid min-w-0 gap-1">
            <p className="cb-faint text-[12px] font-semibold" dir="auto">
              {quote.reference}
            </p>
            {/* tabIndex -1: focus moves here when the quote opens; it is not a tab stop */}
            <h2 id={DETAIL_HEADING} tabIndex={-1} className="text-[20px] font-semibold tracking-[-0.02em]" dir="auto">
              {quote.customer}
            </h2>
            <p className="cb-muted text-[12.5px]">
              {t("requestedBy", { name: quote.requestedBy, time: fmt.moment(quote.requestedAt) })}
            </p>
          </div>
          <StatusBadge status={quote.status} />
        </header>
        <DecisionNote quote={quote} />
        <NextStep quote={quote} />
        {quote.actions.reply && (
          <ReplyForm
            busy={busy === "reply"}
            blocked={blocked}
            failure={problemFor("reply")}
            note={replyDraft}
            onNote={onReplyDraft}
            onSend={reply}
          />
        )}
        <p role="status" className="sr-only">
          {replySent ? t("replySent") : ""}
        </p>
        <Progress
          quote={quote}
          busy={busy === "retryDocument"}
          blocked={blocked}
          stale={unconfirmed}
          failure={problemFor("retryDocument")}
          onRetryDocument={idle(onRetryDocument)}
        />
      </Land>

      <div className="grid items-start gap-4 max-sm:gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-4 max-sm:gap-3">
          <Lines quote={quote} />
          <ActivityCard quote={quote} />
        </div>
        <div className="grid gap-4 max-sm:gap-3">
          <Details quote={quote} />
          {quote.actions.withdraw && (
            <Withdraw
              busy={busy === "withdraw"}
              blocked={blocked}
              failure={problemFor("withdraw")}
              onWithdraw={idle(onWithdraw)}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/** A copy kept after a refresh failed: says so, and offers a fresh read. */
function StaleNote({ onRefresh }: Readonly<{ onRefresh: () => void }>) {
  const t = useTranslations("Quotes");
  const tCommon = useTranslations("Common");
  return (
    <div role="alert" className="m-alert flex-wrap items-center text-[13px]" data-tone="error">
      <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
      <span className="min-w-0 flex-1">{t("staleDetail")}</span>
      <button type="button" className="m-btn w-fit" onClick={onRefresh}>
        <RotateCw size={14} aria-hidden="true" />
        {tCommon("retry")}
      </button>
    </div>
  );
}

/** Finance's reason when it asked for changes or declined, and what a decision that could not be recorded means. */
function DecisionNote({ quote }: Readonly<{ quote: QuoteDetail }>) {
  const t = useTranslations("Quotes");
  const fmt = useDateFormat();
  const { decision } = quote;
  if (decision.state === "failed") {
    return (
      <p className="m-alert text-[13px]" data-tone="error">
        <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
        <span>{t("decisionFailedNote")}</span>
      </p>
    );
  }
  if (decision.state !== "changes_requested" && decision.state !== "rejected") return null;
  return (
    <div className="grid gap-1 rounded-2xl bg-(--cb-surface-2) p-3.5 text-[13px]">
      <p className="font-semibold">
        {t(`reasonTitle_${decision.state}`, { name: decision.by, time: fmt.moment(decision.at) })}
      </p>
      <p className="cb-muted whitespace-pre-line" dir="auto">
        {decision.reason}
      </p>
    </div>
  );
}

/** Who acts next, in one line. */
function NextStep({ quote }: Readonly<{ quote: QuoteDetail }>) {
  const t = useTranslations("Quotes");
  const next = nextAction(quote);
  if (next === "none") return null;
  return (
    <p className="text-[13px]">
      <span className="font-semibold">{t("nextLabel")}</span> {t(`next_${next}`)}
    </p>
  );
}

const STEP_ICON: Readonly<Record<StepState, typeof Check>> = {
  done: Check,
  current: Clock3,
  waiting: Minus,
  blocked: X,
  stopped: Minus,
};

type ProgressProps = Readonly<{
  quote: QuoteDetail;
  busy: boolean;
  blocked: boolean;
  /** the copy may be out of date: its document link waits for a refresh too */
  stale: boolean;
  failure: FailureKey | null;
  onRetryDocument: () => void;
}>;

function Progress({ quote, busy, blocked, stale, failure, onRetryDocument }: ProgressProps) {
  const t = useTranslations("Quotes");
  return (
    <div className="grid gap-2">
      <h3 className="text-[14px] font-semibold">{t("progressTitle")}</h3>
      <ol className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
        {progressSteps(quote).map((step) => (
          <li
            key={step.id}
            className="grid content-start gap-1.5 rounded-2xl p-3.5 shadow-[inset_0_0_0_1px_var(--cb-line)]"
          >
            <StepHead step={step} />
            <StepDetail step={step} quote={quote} />
            {step.id === "document" && (
              <DocumentControl
                quote={quote}
                busy={busy}
                blocked={blocked}
                stale={stale}
                failure={failure}
                onRetry={onRetryDocument}
              />
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function StepHead({ step }: Readonly<{ step: Step }>) {
  const t = useTranslations("Quotes");
  const Icon = STEP_ICON[step.state];
  const mark =
    step.state === "done" ? "bg-(--cb-pill) text-(--cb-on-pill)" : "shadow-[inset_0_0_0_1.5px_var(--cb-line-2)]";
  const blocked = step.state === "blocked" ? "text-(--m-red-700) shadow-[inset_0_0_0_1.5px_var(--m-red-700)]" : "";
  return (
    <p className="flex items-center gap-2 text-[13px] font-semibold">
      <span className={`grid h-6 w-6 flex-none place-items-center rounded-full ${mark} ${blocked}`}>
        <Icon size={13} strokeWidth={2} aria-hidden="true" />
      </span>
      {t(`step_${step.id}`)}
      <span className="sr-only">: {t(`stepState_${step.state}`)}</span>
    </p>
  );
}

/** One line under each step: when it happened, or what it waits for. */
function StepDetail({ step, quote }: Readonly<{ step: Step; quote: QuoteDetail }>) {
  const t = useTranslations("Quotes");
  const fmt = useDateFormat();
  const text = (() => {
    if (step.state === "stopped") return t("stepStopped");
    switch (step.id) {
      case "request":
        return t("request_sent", { time: fmt.moment(quote.requestedAt) });
      case "decision":
        return decisionText(quote, t, fmt);
      case "document":
        return quote.decision.state === "approved" ? t(`document_${quote.document.state}`) : t("afterApproval");
      default:
        return orderText(quote, t, fmt);
    }
  })();
  return (
    <p className="cb-muted text-[12.5px]" dir="auto">
      {text}
    </p>
  );
}

type T = ReturnType<typeof useTranslations<"Quotes">>;
type Fmt = ReturnType<typeof useDateFormat>;

function decisionText(quote: QuoteDetail, t: T, fmt: Fmt): string {
  const { decision } = quote;
  switch (decision.state) {
    case "waiting":
      return decision.dueBy === null
        ? t("decision_waiting")
        : t("decision_waiting_due", { due: fmt.day(decision.dueBy) });
    case "failed":
      return t("decision_failed");
    default:
      return t(`decision_${decision.state}`, { name: decision.by, time: fmt.moment(decision.at) });
  }
}

function orderText(quote: QuoteDetail, t: T, fmt: Fmt): string {
  const { order } = quote;
  switch (order.state) {
    case "none":
      return quote.decision.state === "approved" ? t("orderNone_approved") : t("afterApproval");
    case "pending":
      return t("order_pending_since", { time: fmt.moment(order.since) });
    case "created":
      return t("order_created_ref", { reference: order.reference, time: fmt.moment(order.at) });
    default:
      return t("order_cancelled_reason", { reason: order.reason, time: fmt.moment(order.at) });
  }
}

/** The quote document: a download once ready; when it failed, the request stays and Melp can be asked to make it again. */
function DocumentControl({
  quote,
  busy,
  blocked,
  stale,
  failure,
  onRetry,
}: Omit<ProgressProps, "onRetryDocument"> & Readonly<{ onRetry: () => void }>) {
  const t = useTranslations("Quotes");
  const { document: doc } = quote;
  // an out-of-date copy may link a document that was replaced or withdrawn
  if (doc.state === "ready" && stale) return <p className="cb-muted text-[12.5px]">{t("documentAfterRefresh")}</p>;
  if (doc.state === "ready") {
    return (
      <a href={doc.url} target="_blank" rel="noopener noreferrer" className="m-btn mt-1 w-fit">
        <Download size={14} aria-hidden="true" />
        {t("downloadDocument", { version: doc.version })}
        <span className="sr-only">{t("opensNewTab")}</span>
      </a>
    );
  }
  return (
    <>
      {quote.actions.retryDocument && (
        <button
          type="button"
          className="m-btn mt-1 w-fit aria-disabled:cursor-progress aria-disabled:opacity-60"
          aria-disabled={blocked || undefined}
          aria-busy={busy || undefined}
          onClick={onRetry}
        >
          <RotateCw size={14} aria-hidden="true" />
          {t(busy ? "retryingDocument" : "retryDocument")}
        </button>
      )}
      {failure && <Problem failure={failure} change />}
    </>
  );
}

/** What was asked for; prices only once finance has approved them, from the approved price book. */
function Lines({ quote }: Readonly<{ quote: QuoteDetail }>) {
  const t = useTranslations("Quotes");
  const priced = quote.decision.state === "approved";
  // alignment is added per column: one text-align class each, so none overrides another
  const cell = "whitespace-nowrap border-b border-(--cb-line) px-3.5 py-2.5 font-semibold";
  const th = `${cell} text-start`;
  const num = `${cell} text-end`;
  return (
    <section className="cb-pane overflow-hidden" aria-labelledby="quote-lines">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-(--cb-line) px-5 py-3 max-sm:px-4">
        <h3 id="quote-lines" className="text-[14px] font-semibold">
          {t("linesTitle")}
        </h3>
        {!priced && <p className="cb-faint text-[12px]">{t("pricedOnApproval")}</p>}
      </div>
      <ScrollRegion labelledBy="quote-lines">
        <table className="w-full border-collapse text-[13px]">
          <caption className="sr-only">{t("linesTitle")}</caption>
          <thead>
            <tr className="cb-muted bg-(--cb-surface-2) text-xs">
              <th scope="col" className={`${th} ps-5 max-sm:ps-4`}>
                {t("colProduct")}
              </th>
              <th scope="col" className={num}>
                {t("colQuantity")}
              </th>
              <th scope="col" className={th}>
                {t("colTerm")}
              </th>
              {priced && (
                <th scope="col" className={num}>
                  {t("colUnitPrice")}
                </th>
              )}
              {priced && (
                <th scope="col" className={num}>
                  {t("colDiscount")}
                </th>
              )}
              {priced && (
                <th scope="col" className={`${num} pe-5`}>
                  {t("colLineTotal")}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {quote.lines.map((line) => (
              <tr key={line.id} className="border-b border-(--cb-line) last:border-b-0">
                <td className="py-2 ps-5 pe-3.5 font-semibold max-sm:ps-4" dir="auto">
                  {line.product}
                </td>
                <td className="px-3.5 py-2 text-end tabular-nums">{line.quantity}</td>
                <td className="cb-muted px-3.5 py-2 whitespace-nowrap">
                  {t("termMonths", { count: line.termMonths })}
                </td>
                {priced && (
                  <td className="px-3.5 py-2 text-end whitespace-nowrap">
                    {line.unitPrice && <Amount money={line.unitPrice} />}
                  </td>
                )}
                {priced && (
                  <td className="px-3.5 py-2 text-end whitespace-nowrap tabular-nums">
                    {line.discountBps !== null && <Discount bps={line.discountBps} />}
                  </td>
                )}
                {priced && (
                  <td className="py-2 ps-3.5 pe-5 text-end font-semibold whitespace-nowrap">
                    {line.total && <Amount money={line.total} />}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
          {priced && quote.total && (
            <tfoot>
              <tr className="border-t border-(--cb-line)">
                <th scope="row" colSpan={5} className="py-2.5 ps-5 pe-3.5 text-end font-semibold max-sm:ps-4">
                  {t("quoteTotal")}
                </th>
                <td className="py-2.5 ps-3.5 pe-5 text-end text-[14px] font-semibold whitespace-nowrap">
                  <Amount money={quote.total} />
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </ScrollRegion>
    </section>
  );
}

/** A discount in the reader's locale, formatted exactly from its basis points. */
function Discount({ bps }: Readonly<{ bps: number }>) {
  const locale = useLocale();
  return <>{formatBasisPoints(locale, bps)}</>;
}

function Details({ quote }: Readonly<{ quote: QuoteDetail }>) {
  const t = useTranslations("Quotes");
  const fmt = useDateFormat();
  return (
    <section className="cb-pane grid gap-1 p-5" aria-labelledby="quote-details">
      <h3 id="quote-details" className="mb-1 text-[14px] font-semibold">
        {t("detailsTitle")}
      </h3>
      <dl>
        <Fact label={t("field_startOn")}>{fmt.calendarDay(quote.startOn)}</Fact>
        <Fact label={t("field_validUntil")}>
          {quote.validUntil === null ? t("afterApproval") : fmt.calendarDay(quote.validUntil)}
        </Fact>
        <Fact label={t("field_deal")}>
          {quote.dealId === null ? (
            t("notLinked")
          ) : (
            <Link
              href={{ pathname: "/deals", query: { deal: quote.dealId } }}
              className="underline underline-offset-[3px]"
            >
              {t("openDeal")}
            </Link>
          )}
        </Fact>
        <Fact label={t("field_note")}>{quote.note ?? t("notGiven")}</Fact>
      </dl>
    </section>
  );
}

function ActivityCard({ quote }: Readonly<{ quote: QuoteDetail }>) {
  const t = useTranslations("Quotes");
  const fmt = useDateFormat();
  return (
    <section className="cb-pane grid gap-2 p-5" aria-labelledby={ACTIVITY_HEADING}>
      {/* tabIndex -1: focus moves here after a reply is sent; it is not a tab stop */}
      <h3 id={ACTIVITY_HEADING} tabIndex={-1} className="text-[14px] font-semibold">
        {t("activityTitle")}
      </h3>
      {quote.activity.length === 0 ? (
        <p className="cb-muted text-[13px]">{t("noActivity")}</p>
      ) : (
        <ol className="grid gap-3">
          {quote.activity.map((a) => (
            <li key={a.id} className="grid gap-0.5 border-s-2 border-(--cb-line) ps-3 text-[13px]">
              <p className="cb-faint text-[12px]">
                <span dir="auto">{a.who}</span> · {t(`actor_${a.actor}`)} ·{" "}
                <time dateTime={a.at}>{fmt.moment(a.at)}</time>
              </p>
              <p className="whitespace-pre-line" dir="auto">
                {a.text}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** The answer when finance asked for changes. What was typed stays if sending fails. */
type ReplyFormProps = Readonly<{
  busy: boolean;
  blocked: boolean;
  failure: FailureKey | null;
  note: string;
  onNote: (note: string) => void;
  /** resolves true once the API accepted the reply; the page then clears the note */
  onSend: (note: string) => Promise<boolean>;
}>;

function ReplyForm({ busy, blocked, failure, note, onNote, onSend }: ReplyFormProps) {
  const t = useTranslations("Quotes");
  const id = useId();
  const [error, setError] = useState<"required" | "invalid" | null>(null);
  const errorId = `${id}-error`;

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    // the button stays focusable while sending (aria-disabled), so a press is ignored here
    if (blocked) return;
    const parsed = QuoteReplyRequestSchema.shape.note.safeParse(note);
    if (!parsed.success) {
      setError(note.trim() === "" ? "required" : "invalid");
      // focus after React commits the error text and aria-invalid, so the field is read with its reason
      requestAnimationFrame(() => document.getElementById(id)?.focus());
      return;
    }
    setError(null);
    await onSend(parsed.data);
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      noValidate
      className="grid gap-2 rounded-2xl p-3.5 shadow-[inset_0_0_0_1px_var(--cb-line)]"
      aria-labelledby={`${id}-title`}
    >
      <h3 id={`${id}-title`} className="text-[14px] font-semibold">
        {t("replyTitle")}
      </h3>
      <label htmlFor={id} className="text-[13px] font-semibold">
        {t("replyLabel")}
      </label>
      <textarea
        id={id}
        className="m-input h-auto min-h-24 py-3"
        dir="auto"
        required
        readOnly={busy}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        value={note}
        onChange={(e) => {
          onNote(e.target.value);
          if (error) setError(null);
        }}
      />
      {error && (
        <span id={errorId} className="text-[12px] font-semibold text-(--m-red-700)">
          {t(error === "required" ? "errorRequired" : "errorInvalid_note")}
        </span>
      )}
      {failure && <Problem failure={failure} kept="keptValues" change />}
      <button
        type="submit"
        className="m-btn m-btn-primary w-fit aria-disabled:cursor-progress aria-disabled:opacity-60"
        aria-disabled={blocked || undefined}
        aria-busy={busy || undefined}
      >
        {t(busy ? "replySending" : "replySubmit")}
      </button>
    </form>
  );
}

/** Withdrawing asks once more in place, so a single press never ends a request. */
function Withdraw({
  busy,
  blocked,
  failure,
  onWithdraw,
}: Readonly<{ busy: boolean; blocked: boolean; failure: FailureKey | null; onWithdraw: () => void }>) {
  const t = useTranslations("Quotes");
  const [asking, setAsking] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const ask = (on: boolean) => {
    setAsking(on);
    // focus follows the control that replaced the pressed one
    requestAnimationFrame(() => (on ? confirmRef : startRef).current?.focus());
  };
  return (
    <section className="cb-pane grid gap-2 p-5" aria-labelledby="quote-withdraw">
      <h3 id="quote-withdraw" className="text-[14px] font-semibold">
        {t("withdrawTitle")}
      </h3>
      <p className="cb-muted text-[12.5px] leading-relaxed">{t("withdrawBody")}</p>
      {asking ? (
        <div className="flex flex-wrap gap-2">
          {/* ink, not Melp Red: the reply stays the one primary action of the view */}
          <button
            ref={confirmRef}
            type="button"
            className="m-btn m-btn-ink w-fit aria-disabled:cursor-progress aria-disabled:opacity-60"
            aria-disabled={blocked || undefined}
            aria-busy={busy || undefined}
            onClick={onWithdraw}
          >
            {t(busy ? "withdrawing" : "withdrawConfirm")}
          </button>
          {/* the withdrawal cannot be called back once sent: Keep waits for its answer (stays focusable) */}
          <button
            type="button"
            className="m-btn w-fit aria-disabled:cursor-progress aria-disabled:opacity-60"
            aria-disabled={busy || undefined}
            onClick={() => {
              if (!busy) ask(false);
            }}
          >
            {t("withdrawKeep")}
          </button>
        </div>
      ) : (
        <button ref={startRef} type="button" className="m-btn w-fit" onClick={() => ask(true)}>
          {t("withdraw")}
        </button>
      )}
      {failure && <Problem failure={failure} change />}
    </section>
  );
}
