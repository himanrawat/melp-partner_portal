"use client";

import { useEffect, useId, useRef, useState, type SubmitEvent } from "react";
import { ArrowLeft, Check, CircleAlert, Clock3, ExternalLink, Minus, RotateCw, Star, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { AddInfoRequestSchema, type Activity, type DealDetail, type Protection, type Workspace } from "@melp/contracts";
import { Land } from "../../components/corbel/components/land";
import { useDateFormat } from "../format/use-date-format";
import {
  extensionView,
  nextAction,
  progressSteps,
  protectionLeft,
  type ExtensionView,
  type FailureKey,
  type Step,
  type StepState,
} from "./deals-model";
import { Fact, Problem, StatusBadge } from "./deals-parts";

export const DETAIL_HEADING = "deal-detail-title";
const ACTIVITY_HEADING = "deal-activity";

export type DetailAction = "addInfo" | "extend" | "workspace" | "favorite";

export type DetailProps = Readonly<{
  deal: DealDetail;
  now: Date;
  busy: DetailAction | null;
  problem: Readonly<{ action: DetailAction; failure: FailureKey }> | null;
  /** The last refresh could not reach the API: the copy may be out of date, so its actions wait for a refresh. */
  stale: boolean;
  /** A fresh read is on its way: the copy's actions and workspace link wait until it confirms them. */
  checking: boolean;
  onRefresh: () => void;
  onBack: () => void;
  /** Sends the information Melp asked for; resolves true once the API accepted it. */
  onAddInfo: (note: string) => Promise<boolean>;
  /** Each resolves true once the API accepted the request. */
  onExtend: () => Promise<boolean>;
  onWorkspace: () => Promise<boolean>;
  onFavorite: () => void;
  /** The note typed for Melp, kept by the page per record, so a refresh or a failed send never loses it. */
  noteDraft: string;
  onNoteDraft: (note: string) => void;
}>;

/** Whether the control for an action (and so its failure) is on screen for this record's state. */
function controlShown(deal: DealDetail, action: DetailAction): boolean {
  switch (action) {
    case "addInfo":
      return deal.actions.addInfo;
    case "workspace":
      // shown in the workspace step of a deal; a ready workspace shows its link, not the create control or its failure
      return (
        deal.kind === "deal" &&
        deal.workspace.state !== "ready" &&
        progressSteps(deal).some((s) => s.id === "workspace")
      );
    case "extend":
      return deal.kind === "deal";
    default:
      return true;
  }
}

const PROTECTION_HEADING = "deal-protection";
const PROGRESS_HEADING = "deal-progress";
type Announcement = "addInfoSent" | "extensionSent" | "workspaceSent";

export function DealDetailView({
  deal,
  now,
  busy,
  problem,
  stale,
  checking,
  onRefresh,
  onBack,
  onAddInfo,
  onExtend,
  onWorkspace,
  onFavorite,
  noteDraft,
  onNoteDraft,
}: DetailProps) {
  const t = useTranslations("Deals");
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const problemFor = (action: DetailAction) => (problem?.action === action ? problem.failure : null);
  // a failure shows beside its control; if the record's new state took that control away, it shows at the top
  const orphan = problem !== null && !controlShown(deal, problem.action) ? problem.failure : null;
  const favoriteFailure = problemFor("favorite");
  /*
   * While any request for this record is sending, or the copy is stale,
   * every action on it is blocked: its buttons stay focusable (aria-disabled, not disabled, so
   * keyboard focus is not lost) and a press is ignored here. aria-busy marks
   * only the request in progress.
   */
  const unconfirmed = stale || checking;
  const blocked = busy !== null || unconfirmed;
  const idle = (run: () => void) => () => {
    if (!blocked) run();
  };
  /*
   * The form goes away once the API no longer asks for information, so this
   * view (one per record) moves focus to the activity, and only while it is
   * still shown: an answer arriving after the person opened another record
   * must not move their focus.
   */
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);
  /*
   * A request that succeeded may replace the pressed control (the form goes,
   * the extension button becomes text, the workspace button a link), so it is
   * announced and focus moves to the section that shows the outcome.
   */
  const settle = (sent: boolean, message: Announcement, focusId: string) => {
    if (!shown.current || !sent) return;
    setAnnouncement(message);
    requestAnimationFrame(() => {
      if (shown.current) document.getElementById(focusId)?.focus();
    });
  };
  const addInfo = async (note: string) => {
    if (blocked) return false;
    const sent = await onAddInfo(note);
    settle(sent, "addInfoSent", ACTIVITY_HEADING);
    return sent;
  };
  const extend = async () => {
    if (blocked) return;
    settle(await onExtend(), "extensionSent", PROTECTION_HEADING);
  };
  const workspace = async () => {
    if (blocked) return;
    settle(await onWorkspace(), "workspaceSent", PROGRESS_HEADING);
  };
  return (
    <div className="grid gap-4 max-sm:gap-3">
      <BackButton onBack={onBack} />
      {stale && <StaleNote onRefresh={onRefresh} />}
      <Land
        immediate
        className="cb-pane grid gap-3 p-5 sm:p-6"
        aria-labelledby={DETAIL_HEADING}
        aria-busy={checking || undefined}
      >
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid min-w-0 gap-1">
            <p className="cb-faint text-[12px] font-semibold">
              {t(`kind_${deal.kind}`)} · {t(`direction_${deal.direction}`)}
            </p>
            {/* tabIndex -1: focus moves here when the detail opens (focusHeading); it is not a tab stop */}
            <h2 id={DETAIL_HEADING} tabIndex={-1} className="text-[20px] font-semibold tracking-[-0.02em]" dir="auto">
              {deal.company}
            </h2>
            {deal.title && (
              <p className="cb-muted text-[13.5px]" dir="auto">
                {deal.title}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={deal.status} />
            <button
              type="button"
              aria-pressed={deal.favorite}
              aria-label={t("favorite", { company: deal.company })}
              aria-disabled={blocked || undefined}
              aria-busy={busy === "favorite" || undefined}
              onClick={idle(onFavorite)}
              className="cb-muted grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-(--cb-well) hover:text-(--cb-text) aria-disabled:cursor-progress aria-disabled:opacity-60"
            >
              <Star size={17} strokeWidth={1.8} aria-hidden="true" fill={deal.favorite ? "currentColor" : "none"} />
            </button>
          </div>
        </header>
        {favoriteFailure && <Problem failure={favoriteFailure} kept="kept" change />}
        {orphan && <Problem failure={orphan} kept="kept" change />}
        <ReasonNote deal={deal} />
        {deal.actions.addInfo && (
          <AddInfoForm
            busy={busy === "addInfo"}
            blocked={blocked}
            failure={problemFor("addInfo")}
            note={noteDraft}
            onNote={onNoteDraft}
            onSend={addInfo}
          />
        )}
        <p role="status" className="sr-only">
          {announcement === null ? "" : t(announcement)}
        </p>
        <Progress
          deal={deal}
          busy={busy === "workspace"}
          blocked={blocked}
          stale={unconfirmed}
          failure={problemFor("workspace")}
          onWorkspace={() => void workspace()}
        />
      </Land>

      <div className="grid items-start gap-4 max-sm:gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-4 max-sm:gap-3">
          <ActivityCard deal={deal} />
          <Details deal={deal} />
        </div>
        {deal.kind === "deal" && (
          <ProtectionCard
            protection={deal.protection}
            canExtend={deal.actions.extend}
            now={now}
            busy={busy === "extend"}
            blocked={blocked}
            failure={problemFor("extend")}
            onExtend={() => void extend()}
          />
        )}
      </div>
    </div>
  );
}

export function BackButton({
  onBack,
  busy = false,
}: Readonly<{
  onBack: () => void;
  /** a send is on its way: Back waits for its answer (stays focusable) */ busy?: boolean;
}>) {
  const t = useTranslations("Deals");
  return (
    <button
      type="button"
      onClick={() => {
        if (!busy) onBack();
      }}
      aria-disabled={busy || undefined}
      className="cb-muted inline-flex w-fit items-center gap-1.5 text-[13px] font-semibold hover:text-(--cb-text) aria-disabled:cursor-progress aria-disabled:opacity-60"
    >
      <ArrowLeft size={15} aria-hidden="true" className="rtl:-scale-x-100" />
      {t("back")}
    </button>
  );
}

/** Why Melp did not accept, or why a request was refused: the reason in words and the reviewer's own note. */
function ReasonNote({ deal }: Readonly<{ deal: DealDetail }>) {
  const t = useTranslations("Deals");
  const { review } = deal;
  if (review.state !== "rejected" && review.state !== "conflict") return null;
  return (
    <div className="m-alert text-[13px]" data-tone="error">
      <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
      <div className="grid gap-1">
        <p className="font-semibold">{t(review.state === "conflict" ? "conflictTitle" : "rejectedTitle")}</p>
        {review.reason !== null && <p>{t(`reason_${review.reason}`)}</p>}
        {review.note && (
          <p className="cb-muted" dir="auto">
            {t("reviewerNote", { note: review.note })}
          </p>
        )}
      </div>
    </div>
  );
}

const STEP_ICON: Readonly<Record<StepState, typeof Check>> = {
  done: Check,
  current: Clock3,
  waiting: Minus,
  blocked: X,
};

/** Submission, review and workspace creation as separate steps, each with its own state. */
/** A copy kept after a refresh failed: says so, and offers a fresh read. */
function StaleNote({ onRefresh }: Readonly<{ onRefresh: () => void }>) {
  const t = useTranslations("Deals");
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

function Progress({
  deal,
  busy,
  blocked,
  stale,
  failure,
  onWorkspace,
}: Readonly<{
  deal: DealDetail;
  busy: boolean;
  blocked: boolean;
  stale: boolean;
  failure: FailureKey | null;
  onWorkspace: () => void;
}>) {
  const t = useTranslations("Deals");
  const steps = progressSteps(deal);
  return (
    <div className="grid gap-2">
      {/* tabIndex -1: focus moves here after a workspace request succeeds; it is not a tab stop */}
      <h3 id={PROGRESS_HEADING} tabIndex={-1} className="text-[14px] font-semibold">
        {t("progressTitle")}
      </h3>
      <ol className={`grid gap-2 ${steps.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
        {steps.map((step) => (
          <li
            key={step.id}
            className="grid content-start gap-1.5 rounded-2xl p-3.5 shadow-[inset_0_0_0_1px_var(--cb-line)]"
          >
            <StepHead step={step} />
            <StepDetail step={step} deal={deal} />
            {step.id === "workspace" && deal.kind === "deal" && (
              <WorkspaceControl
                workspace={deal.workspace}
                canCreate={deal.actions.createWorkspace}
                busy={busy}
                blocked={blocked}
                stale={stale}
                failure={failure}
                onCreate={onWorkspace}
              />
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function StepHead({ step }: Readonly<{ step: Step }>) {
  const t = useTranslations("Deals");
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

function StepDetail({ step, deal }: Readonly<{ step: Step; deal: DealDetail }>) {
  const t = useTranslations("Deals");
  const fmt = useDateFormat();
  if (step.id === "submission") {
    return (
      <p className="cb-muted text-[12.5px]">
        {t(`submission_${deal.submission.state}`, { time: fmt.moment(deal.submission.at) })}
      </p>
    );
  }
  if (step.id === "review") {
    const { review } = deal;
    const decided = review.decidedAt === null ? "" : fmt.moment(review.decidedAt);
    const due = review.dueBy === null ? null : fmt.day(review.dueBy);
    const key =
      due !== null && (review.state === "waiting" || review.state === "in_review")
        ? `review_${review.state}_due`
        : `review_${review.state}`;
    return <p className="cb-muted text-[12.5px]">{t(key, { time: decided, due: due ?? "" })}</p>;
  }
  return <p className="cb-muted text-[12.5px]">{t(`workspace_${step.detail}`)}</p>;
}

function WorkspaceControl({
  workspace,
  canCreate,
  busy,
  blocked,
  stale,
  failure,
  onCreate,
}: Readonly<{
  workspace: Workspace;
  canCreate: boolean;
  busy: boolean;
  blocked: boolean;
  stale: boolean;
  failure: FailureKey | null;
  onCreate: () => void;
}>) {
  const t = useTranslations("Deals");
  // a stale copy's link waits for a refresh that confirms access, like every other action
  if (workspace.state === "ready" && stale) return null;
  if (workspace.state === "ready" && workspace.url !== null) {
    return (
      <a href={workspace.url} target="_blank" rel="noopener noreferrer" className="m-btn mt-1 w-fit">
        {t("openWorkspace")}
        <ExternalLink size={14} aria-hidden="true" />
        <span className="sr-only">{t("opensNewTab")}</span>
      </a>
    );
  }
  return (
    <>
      {canCreate && (
        <button
          type="button"
          className="m-btn m-btn-primary mt-1 w-fit aria-disabled:cursor-progress aria-disabled:opacity-60"
          aria-disabled={blocked || undefined}
          aria-busy={busy || undefined}
          onClick={onCreate}
        >
          {t(busy || workspace.state === "creating" ? "creatingWorkspace" : "createWorkspace")}
        </button>
      )}
      {failure && <Problem failure={failure} kept="kept" change />}
    </>
  );
}

/**
 * The answer when Melp asked for more information (offered only when the API
 * permits `addInfo`). What was typed stays if sending fails; once sent, the
 * detail view moves focus to the activity, where the answer now appears.
 */
type AddInfoProps = Readonly<{
  busy: boolean;
  blocked: boolean;
  failure: FailureKey | null;
  /** kept by the page, so it survives a refresh of the record */
  note: string;
  onNote: (note: string) => void;
  onSend: (note: string) => Promise<boolean>;
}>;

function AddInfoForm({ busy, blocked, failure, note, onNote, onSend }: AddInfoProps) {
  const t = useTranslations("Deals");
  const id = useId();
  const [error, setError] = useState<"required" | "invalid" | null>(null);
  const errorId = `${id}-error`;

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    // the button stays focusable while sending (aria-disabled), so a press is ignored here
    if (blocked) return;
    const parsed = AddInfoRequestSchema.shape.note.safeParse(note);
    if (!parsed.success) {
      setError(note.trim() === "" ? "required" : "invalid");
      // focus after React commits the error text and aria-invalid, so the field is read with its reason
      requestAnimationFrame(() => document.getElementById(id)?.focus());
      return;
    }
    setError(null);
    // the page clears the kept note once the API accepted it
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
        {t("addInfoTitle")}
      </h3>
      <p className="cb-muted text-[12.5px]">{t("addInfoHint")}</p>
      <label htmlFor={id} className="text-[13px] font-semibold">
        {t("addInfoLabel")}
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
          {t(error === "required" ? "errorRequired" : "errorInvalid_textarea")}
        </span>
      )}
      {failure && <Problem failure={failure} kept="keptValues" change />}
      <button
        type="submit"
        className="m-btn m-btn-primary w-fit aria-disabled:cursor-progress aria-disabled:opacity-60"
        aria-disabled={blocked || undefined}
        aria-busy={busy || undefined}
      >
        {t(busy ? "addInfoSending" : "addInfoSubmit")}
      </button>
    </form>
  );
}

/** Protection countdown and the policy's extension; every date and length is the API's. */
function ProtectionCard({
  protection,
  canExtend,
  now,
  busy,
  blocked,
  failure,
  onExtend,
}: Readonly<{
  protection: Protection;
  canExtend: boolean;
  now: Date;
  busy: boolean;
  blocked: boolean;
  failure: FailureKey | null;
  onExtend: () => void;
}>) {
  const t = useTranslations("Deals");
  const fmt = useDateFormat();
  const left = protectionLeft(protection, now);
  const { extension } = protection;
  const view = extensionView(protection, canExtend);
  return (
    <Land i={2} className="cb-pane grid gap-3 p-5 sm:p-6" aria-labelledby={PROTECTION_HEADING}>
      {/* tabIndex -1: focus moves here after an extension request succeeds; it is not a tab stop */}
      <h3 id={PROTECTION_HEADING} tabIndex={-1} className="text-[15px] font-semibold">
        {t("protectionTitle")}
      </h3>
      {protection.state === "not_started" && <p className="cb-muted text-[13px]">{t("protectionNotStarted")}</p>}
      {protection.state === "expired" && protection.endsAt !== null && (
        <p className="cb-muted text-[13px]">{t("protectionExpired", { date: fmt.day(protection.endsAt) })}</p>
      )}
      {left !== null && protection.endsAt !== null && (
        <div className="grid gap-2">
          <p className="text-[26px] leading-none font-semibold tracking-tight">
            {t("daysLeft", { count: left.daysLeft })}
          </p>
          <div className="h-1.5 overflow-hidden rounded-full bg-(--cb-line-2)" aria-hidden="true">
            <div
              className="h-full rounded-full bg-(--cb-pill)"
              style={{ width: `${Math.round(left.elapsed * 100)}%` }}
            />
          </div>
          <p className="cb-muted text-[12.5px]">{t("protectionEnds", { date: fmt.day(protection.endsAt) })}</p>
        </div>
      )}
      {extension !== null && (
        <ExtensionTerms extension={extension} view={view} busy={busy} blocked={blocked} onExtend={onExtend} />
      )}
      {failure && <Problem failure={failure} kept="kept" change />}
    </Land>
  );
}

/** The extension terms fixed when protection started, and the request button or its state. */
function ExtensionTerms({
  extension,
  view,
  busy,
  blocked,
  onExtend,
}: Readonly<{
  extension: NonNullable<Protection["extension"]>;
  view: ExtensionView;
  busy: boolean;
  blocked: boolean;
  onExtend: () => void;
}>) {
  const t = useTranslations("Deals");
  return (
    <>
      <dl className="mt-1">
        <Fact label={t("extensionsLabel")}>
          {t("extensionsUsed", { used: extension.used, allowed: extension.allowed })}
        </Fact>
        <Fact label={t("extensionLengthLabel")}>{t("extensionDays", { count: extension.days })}</Fact>
      </dl>
      {view === "available" ? (
        <button
          type="button"
          className="m-btn w-fit aria-disabled:cursor-progress aria-disabled:opacity-60"
          aria-disabled={blocked || undefined}
          aria-busy={busy || undefined}
          onClick={onExtend}
        >
          {t("requestExtension", { count: extension.days })}
        </button>
      ) : (
        <p className="cb-muted text-[13px]">{t(`extension_${view}`, { count: extension.days })}</p>
      )}
      {view === "denied" && extension.reason !== null && (
        <p className="cb-muted text-[13px]">{t(`reason_${extension.reason}`)}</p>
      )}
    </>
  );
}

function ActivityCard({ deal }: Readonly<{ deal: DealDetail }>) {
  const t = useTranslations("Deals");
  return (
    <Land i={1} className="cb-pane grid gap-2 p-5 sm:p-6" aria-labelledby={ACTIVITY_HEADING}>
      {/* tabIndex -1: focus moves here after information is sent (AddInfoForm); it is not a tab stop */}
      <h3 id={ACTIVITY_HEADING} tabIndex={-1} className="text-[15px] font-semibold">
        {t("activityTitle")}
      </h3>
      {deal.activity.length === 0 ? (
        <p className="cb-muted text-[13px] leading-relaxed">
          {t("noActivity")} {t(`next_${nextAction(deal)}`)}
        </p>
      ) : (
        <ol className="grid">
          {deal.activity.map((a) => (
            <ActivityRow key={a.id} activity={a} />
          ))}
        </ol>
      )}
    </Land>
  );
}

function ActivityRow({ activity }: Readonly<{ activity: Activity }>) {
  const t = useTranslations("Deals");
  const fmt = useDateFormat();
  const who = activity.actor.name ?? t(`actor_${activity.actor.kind}`);
  return (
    <li className="grid gap-0.5 border-t border-(--cb-line) py-2.5 text-[13px] first:border-t-0">
      <p>
        <span className="font-semibold" dir="auto">
          {who}
        </span>{" "}
        · {t(`event_${activity.event}`)}
      </p>
      {activity.note && (
        <p className="cb-muted whitespace-pre-line" dir="auto">
          {activity.note}
        </p>
      )}
      <time dateTime={activity.at} className="cb-faint text-[12px]">
        {fmt.moment(activity.at)}
      </time>
    </li>
  );
}

function Details({ deal }: Readonly<{ deal: DealDetail }>) {
  const t = useTranslations("Deals");
  const tOnb = useTranslations("Onboarding");
  const fmt = useDateFormat();
  const number = new Intl.NumberFormat(useLocale());
  const none = <span className="cb-faint">{t("notGiven")}</span>;
  return (
    <Land i={3} className="cb-pane grid gap-1 p-5 sm:p-6" aria-labelledby="deal-details">
      <h3 id="deal-details" className="text-[15px] font-semibold">
        {t("detailsTitle")}
      </h3>
      <dl>
        <Fact label={t("field_company")}>{deal.customer.company}</Fact>
        <Fact label={t("field_website")}>{deal.customer.website ?? none}</Fact>
        <Fact label={t("field_country")}>{tOnb(`option_countryRegion.${deal.customer.country}`)}</Fact>
        <Fact label={t("field_contactName")}>{deal.contact.name}</Fact>
        <Fact label={t("field_contactEmail")}>{deal.contact.email}</Fact>
        <Fact label={t("field_contactTitle")}>{deal.contact.title ?? none}</Fact>
        {deal.kind === "deal" && (
          <>
            <Fact label={t("field_description")}>
              <span className="whitespace-pre-line">{deal.opportunity.description}</span>
            </Fact>
            <Fact label={t("field_seats")}>
              {deal.opportunity.seats === null ? none : number.format(deal.opportunity.seats)}
            </Fact>
            <Fact label={t("field_expectedCloseOn")}>
              {deal.opportunity.expectedCloseOn === null ? none : fmt.calendarDay(deal.opportunity.expectedCloseOn)}
            </Fact>
          </>
        )}
        <Fact label={t("field_notes")}>
          {deal.notes === null ? none : <span className="whitespace-pre-line">{deal.notes}</span>}
        </Fact>
        <Fact label={t("submittedBy")}>{deal.submittedBy ?? t("formerMember")}</Fact>
        <Fact label={t("colOwner")}>{deal.owner ?? t("formerMember")}</Fact>
      </dl>
    </Land>
  );
}
