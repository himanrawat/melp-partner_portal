"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { RequestValues } from "./request-fields";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import type { QuoteDetail, QuoteListResponse, QuoteRequest } from "@melp/contracts/draft";
import type { ApiResult } from "../../lib/api/result";
import { QuoteDetailView, type DetailAction } from "./quote-detail";
import { QuoteList } from "./quote-list";
import { quotesApi, type QuoteQuery, type QuotesApi } from "./quotes-api";
import { failureKey, listFailureKey, type FailureKey } from "./quotes-model";
import { Land } from "../../components/corbel/components/land";
import { RetryButton } from "../state/retry-button";
import { StatePanel } from "../state/state-panel";
import type { StateKind } from "../state/state-kind";
import {
  BackButton,
  DETAIL_HEADING,
  LIST_HEADING,
  problemText,
  REQUEST_HEADING,
  Skeleton,
  Unavailable,
  type Kept,
} from "./quotes-parts";
import { RequestForm, type RequestOutcome } from "./request-form";
import { useFocusRecovery } from "../layout/use-focus-recovery";
import { nextListFailure } from "../../lib/api/failure";

/**
 * What the Quotes page shows. `ready` with `data: null` means there is no
 * quotes source yet (before backend phase B-6): the page explains the manual
 * request path and shows no quote.
 */
export type QuotesState =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; data: QuoteListResponse | null }>
  | Readonly<{ status: "error"; lastRefreshedAt: string | null }>;

export type QuotesViewProps = Readonly<{
  state: QuotesState;
  onRetry?: () => void;
  /** Replaced in the development preview; production uses the API. */
  api?: QuotesApi;
}>;

export function QuotesView({ state, onRetry, api = quotesApi }: QuotesViewProps) {
  if (state.status === "loading") return <Skeleton />;
  if (state.status === "error") return <Unavailable lastRefreshedAt={state.lastRefreshedAt} onRetry={onRetry} />;
  return <Quotes initial={state.data} api={api} />;
}

/** Search waits for a pause in typing before asking the API. */
const SEARCH_PAUSE_MS = 300;

/** Failures after which a record may no longer be this person's to see. */
const LOSES_ACCESS: ReadonlySet<FailureKey> = new Set(["failSession", "failDenied", "failNotFound"]);

type View = Readonly<{ name: "list" }> | Readonly<{ name: "detail"; id: string }> | Readonly<{ name: "request" }>;

/** The view lives in the URL (?quote=… or ?request=1), so it can be linked to and Back works. */
function useView(): [View, (next: View) => void] {
  const params = useSearchParams();
  const id = params.get("quote");
  let view: View = { name: "list" };
  if (id) view = { name: "detail", id };
  else if (params.get("request") === "1") view = { name: "request" };

  const go = (next: View) => {
    const search = new URLSearchParams();
    if (next.name === "detail") search.set("quote", next.id);
    if (next.name === "request") search.set("request", "1");
    const query = search.toString();
    window.history.pushState(null, "", query === "" ? window.location.pathname : `?${query}`);
  };
  return [view, go];
}

/** `stale`: the last refresh could not reach the API; the copy may be out of date and its actions wait. */
type DetailEntry =
  | Readonly<{
      status: "ready";
      quote: QuoteDetail;
      stale: boolean;
      /** a read of it is on its way: its actions wait for the answer */ checking: boolean;
    }>
  | Readonly<{ status: "failed"; failure: FailureKey }>;
type DetailProblem = Readonly<{ action: DetailAction; failure: FailureKey }>;

const HEADINGS: Readonly<Record<View["name"], string>> = {
  list: LIST_HEADING,
  detail: DETAIL_HEADING,
  request: REQUEST_HEADING,
};

/** The heading of the view a viewKey names. */
function headingOf(key: string): string {
  if (key.startsWith("detail:")) return DETAIL_HEADING;
  if (key === "request") return REQUEST_HEADING;
  return LIST_HEADING;
}

/** One string per view, so a change of view (by a link, Back or Forward) can be noticed. */
function viewKey(view: View): string {
  if (view.name === "detail") return `detail:${view.id}`;
  return view.name;
}

function Quotes({ initial, api }: Readonly<{ initial: QuoteListResponse | null; api: QuotesApi }>) {
  const t = useTranslations("Quotes");
  const [view, go] = useView();
  const key = viewKey(view);
  /*
   * When the view changes, by a button here or by Back and Forward, focus goes
   * to the new view's heading once it has rendered, so keyboard and
   * screen-reader users know where they are. `focusIfLost` covers a list
   * answer that removes the row that had focus.
   */
  const shownView = useRef(key);
  const pendingFocus = useRef<string | null>(null);
  const focusIfLost = useRef(false);
  useEffect(() => {
    if (shownView.current !== key) {
      shownView.current = key;
      pendingFocus.current = HEADINGS[view.name];
    }
    // only the list can drop a focused row; a quote still loading keeps its own pending heading
    if (
      focusIfLost.current &&
      view.name === "list" &&
      (document.activeElement === null || document.activeElement === document.body)
    ) {
      pendingFocus.current = LIST_HEADING;
    }
    focusIfLost.current = false;
    const target = pendingFocus.current === null ? null : document.getElementById(pendingFocus.current);
    if (target === null) return;
    target.focus();
    pendingFocus.current = null;
  });
  useFocusRecovery(HEADINGS[view.name]);

  const [list, setList] = useState(initial);
  const [query, setQuery] = useState<QuoteQuery>({ status: null, q: "" });
  /** The query on screen, for answers that arrive after it changed. */
  const queryRef = useRef(query);
  const [listLoading, setListLoading] = useState(false);
  const [listFailure, setListFailure] = useState<FailureKey | null>(null);
  const latestList = useRef(0);
  /** Set by Try again: the shown view's heading takes focus once the list comes back (see retryList). */
  const focusAfterRetry = useRef(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [details, setDetails] = useState<Readonly<Record<string, DetailEntry>>>({});
  // keyed by record, so an action still running on one quote never shows on another
  const [detailBusy, setDetailBusy] = useState<Readonly<Record<string, DetailAction>>>({});
  /** A request was denied: the form's permission is being read again, and submitting waits for it. */
  const [requestRecheck, setRequestRecheck] = useState(false);

  const [detailProblem, setDetailProblem] = useState<Readonly<Record<string, DetailProblem>>>({});
  /** Quotes with a change on its way: one at a time per quote. */
  const inFlight = useRef<Set<string>>(new Set());
  /**
   * The newest read or change per quote: a read applies only if nothing newer
   * for that quote started after it, so an older read never replaces a
   * change's answer.
   */
  const tickets = useRef<Map<string, number>>(new Map());
  const nextTicket = (id: string) => {
    const ticket = (tickets.current.get(id) ?? 0) + 1;
    tickets.current.set(id, ticket);
    return ticket;
  };
  /** The newest read started per quote (changes do not count), so only the newest read's denial applies. */
  const latestRead = useRef<Map<string, number>>(new Map());
  /** Denials (or a missing quote) per quote: a change sent before one is not cached when its answer arrives. */
  const revoked = useRef<Map<string, number>>(new Map());
  /** Bumped by Retry, so a quote is read again even when nothing else changed. */
  const [retries, setRetries] = useState(0);
  /**
   * Counts losses of access (signed out, denied, or a list without the grant):
   * a read or change sent before a loss is neither cached nor shown when its
   * answer arrives after it.
   */
  const accessLost = useRef(0);
  /** Whether the screen already shows access as lost; a granted list answer resets it. */
  const accessShownLost = useRef(false);

  /**
   * The quotes on screen may no longer be this person's: every cached quote
   * and every read or change still on its way is dropped, and an open quote
   * is read again only once access is back.
   */
  const loseAccess = () => {
    accessLost.current += 1;
    for (const id of tickets.current.keys()) nextTicket(id);
    setDetails({});
    // already shown as lost (a retry that failed again): focus stays where it is, on Try again
    if (accessShownLost.current) return;
    accessShownLost.current = true;
    // the view shown now (a ref, as this may run after an answer arrives): its controls give way to the reason
    if (shownView.current === "request") pendingFocus.current = REQUEST_HEADING;
    else if (shownView.current !== "list") pendingFocus.current = DETAIL_HEADING;
  };

  /**
   * A signed-out answer to any request ends the session for every quote, so
   * the list is hidden as for a signed-out list read, and a list read on its
   * way is dropped. A denial of one quote may be about that quote only.
   */
  const checkSession = (failure: FailureKey) => {
    if (failure !== "failSession") return;
    latestList.current += 1;
    setListLoading(false);
    setListFailure(failure);
    loseAccess();
  };
  const checkSessionOfRead = useEffectEvent(checkSession);

  /**
   * Asks for the list again; only the newest answer is shown. An outage keeps
   * the last results with the reason; a lost session or access hides them
   * (QuoteList) and drops every cached quote.
   */
  const runQuery = async (next: QuoteQuery) => {
    latestList.current += 1;
    const ticket = latestList.current;
    setListLoading(true);
    const result = await api.list(next);
    if (ticket !== latestList.current) return;
    setListLoading(false);
    // the request permission is settled by this answer (or, after an outage, left to the API, which checks it again)
    setRequestRecheck(false);
    const focusHeading = focusAfterRetry.current;
    focusAfterRetry.current = false;
    if (result.kind === "ok") {
      // the retry view gives way to the quote, the form or the list: its heading takes focus
      if (focusHeading) pendingFocus.current = headingOf(shownView.current);
      setList(result.data);
      setListFailure(null);
      if (result.data.access.granted) accessShownLost.current = false;
      else loseAccess();
      // set with the update, so the render that may remove a focused row sees it
      focusIfLost.current = true;
      return;
    }
    const failure = listFailureKey(result);
    setListFailure((current) => nextListFailure(current, failure));
    if (failure === "failSession" || failure === "failDenied") loseAccess();
  };

  /**
   * A quote whose read was denied (or that is missing) leaves the list at
   * once, count included, and the list is read again, so its summary is not
   * shown until the API confirms what this person may see.
   */
  const dropFromList = (id: string, failure: FailureKey) => {
    setList((current) => {
      if (current === null || !current.items.some((q) => q.id === id)) return current;
      const items = current.items.filter((q) => q.id !== id);
      return { ...current, items, total: items.length };
    });
    // signed out: the list stays hidden until Try again; a read now could clear that without the person asking
    if (list !== null && failure !== "failSession") void runQuery(queryRef.current);
  };
  const dropFromListOfRead = useEffectEvent(dropFromList);

  const changeQuery = (change: Partial<QuoteQuery>) => {
    const next = { ...queryRef.current, ...change };
    queryRef.current = next;
    setQuery(next);
    // focus stays with the filters: a retry's focus move is no longer wanted
    focusAfterRetry.current = false;
    // an answer still on its way is for the old controls: drop it now, not when the next request starts
    latestList.current += 1;
    if (searchTimer.current !== null) clearTimeout(searchTimer.current);
    const wait = change.q === undefined ? 0 : SEARCH_PAUSE_MS;
    searchTimer.current = setTimeout(() => void runQuery(next), wait);
  };
  useEffect(
    () => () => {
      if (searchTimer.current !== null) clearTimeout(searchTimer.current);
    },
    [],
  );

  /*
   * A quote is read again every time it is opened (and on Retry), so finance's
   * decision, the document and the order show as they are now; a copy
   * already here stays meanwhile. Only an outage keeps that copy (marked
   * stale); a lost session, denial or missing quote replaces it.
   */
  const openId = view.name === "detail" ? view.id : null;
  const entry = openId === null ? undefined : details[openId];
  /** Why no quote may be read or offered now: the session or access was lost on the list. */
  let blocked: FailureKey | null = null;
  if (listFailure === "failSession" || listFailure === "failDenied") blocked = listFailure;
  else if (list !== null && !list.access.granted) blocked = "failDenied";
  /*
   * Each read below is keyed by the record and the retry count. When a new
   * read is due, a copy already here is marked as checking in this render
   * (before it paints), so its actions and links wait for the answer.
   */
  const readKey = openId === null || blocked !== null ? null : `${openId}#${retries}`;
  const [markedRead, setMarkedRead] = useState<string | null>(null);
  if (readKey !== markedRead) {
    setMarkedRead(readKey);
    if (readKey !== null && openId !== null) {
      const id = openId;
      setDetails((d) => {
        const shown = d[id];
        return shown?.status === "ready" && !shown.checking ? { ...d, [id]: { ...shown, checking: true } } : d;
      });
    }
  }
  useEffect(() => {
    if (openId === null || blocked !== null) return;
    let live = true;
    // inline rather than nextTicket(), so the effect depends only on the ref
    const ticket = (tickets.current.get(openId) ?? 0) + 1;
    tickets.current.set(openId, ticket);
    const epoch = accessLost.current;
    const read = (latestRead.current.get(openId) ?? 0) + 1;
    latestRead.current.set(openId, read);
    void api.get(openId).then((result) => {
      // a signed-out answer ends the session even if the person has left this quote (not if access was already lost since)
      const failure = result.kind === "ok" ? null : failureKey(result);
      // a denial from before access was regained, or from a read a newer read replaced, is out of date
      const current = accessLost.current === epoch && latestRead.current.get(openId) === read;
      // a current signed-out answer ends the session, even if the person has left this quote
      if (failure !== null && current) checkSessionOfRead(failure);
      /*
       * Denied or missing: the quote may no longer be this person's, whatever
       * else is on its way. Its copy goes now, even if a change is sending or
       * the person has left it, and a change already sent cannot bring it back.
       */
      if (failure !== null && LOSES_ACCESS.has(failure) && current) {
        revoked.current.set(openId, (revoked.current.get(openId) ?? 0) + 1);
        dropFromListOfRead(openId, failure);
        // the quote's controls go away with the copy: focus its failed view's heading
        if (live) pendingFocus.current = DETAIL_HEADING;
        setDetails((d) => ({ ...d, [openId]: { status: "failed", failure } }));
        return;
      }
      if (!live || inFlight.current.has(openId) || tickets.current.get(openId) !== ticket) return;
      if (result.kind === "ok") {
        setDetails((d) => ({ ...d, [openId]: { status: "ready", quote: result.data, stale: false, checking: false } }));
        // a fresh copy settles an unconfirmed change: the copy itself now shows whether it went through
        setDetailProblem((p) => (p[openId]?.failure === "failUnavailable" ? without(p, openId) : p));
        return;
      }
      // only an outage is left here: a copy on screen stays, marked stale
      const outage = failureKey(result);
      setDetails((d) => {
        const shown = d[openId];
        if (shown?.status === "ready") return { ...d, [openId]: { ...shown, stale: true, checking: false } };
        return { ...d, [openId]: { status: "failed", failure: outage } };
      });
    });
    return () => {
      live = false;
    };
  }, [api, openId, retries, blocked]);

  /**
   * Stores a change's answer and asks for the list again: the change may move
   * the quote out of the status filter, and a list answer already on its way
   * may predate it (the new request supersedes it).
   */
  const remember = (quote: QuoteDetail) => {
    // a read started while this change was on its way predates it: it must not replace this answer
    nextTicket(quote.id);
    /*
     * A read started before this success is out of date too, even a denial:
     * the API has just accepted a change to this quote. (A denial that arrived
     * while the change was sending was applied then, and its answer dropped.)
     */
    latestRead.current.set(quote.id, (latestRead.current.get(quote.id) ?? 0) + 1);
    setDetails((d) => ({ ...d, [quote.id]: { status: "ready", quote, stale: false, checking: false } }));
    if (list !== null) void runQuery(queryRef.current);
  };

  /** Runs one change on a quote; its busy state and failure stay with that quote. Resolves true on success. */
  const act = async (
    id: string,
    action: DetailAction,
    call: () => Promise<ApiResult<QuoteDetail>>,
  ): Promise<boolean> => {
    if (inFlight.current.has(id)) return false;
    inFlight.current.add(id);
    nextTicket(id);
    setDetailProblem((p) => without(p, id));
    setDetailBusy((b) => ({ ...b, [id]: action }));
    const epoch = accessLost.current;
    const revokedBefore = revoked.current.get(id) ?? 0;
    const result = await call();
    inFlight.current.delete(id);
    setDetailBusy((b) => without(b, id));
    // access to everything, or to this quote, was lost while this was sending: its answer is neither cached nor shown
    if (accessLost.current !== epoch || (revoked.current.get(id) ?? 0) !== revokedBefore) return false;
    if (result.kind === "ok") {
      remember(result.data);
      return true;
    }
    setDetailProblem((p) => ({ ...p, [id]: { action, failure: failureKey(result) } }));
    /*
     * The change did not go through (a conflict, a denial, an outage): the
     * actions on screen may no longer be the permitted ones, and an
     * interrupted answer leaves the outcome unknown. The copy is marked stale
     * (its actions wait) and read again if it is open; the failure message
     * and anything typed stay.
     */
    setDetails((d) => {
      const shown = d[id];
      return shown?.status === "ready" ? { ...d, [id]: { ...shown, stale: true, checking: false } } : d;
    });
    if (shownView.current === `detail:${id}`) setRetries((n) => n + 1);
    checkSession(failureKey(result));
    return false;
  };

  /** Replies typed for finance, by quote: kept across refreshes and failed sends, cleared once sent. */
  const [replies, setReplies] = useState<Readonly<Record<string, string>>>({});
  const sendReply = async (id: string, note: string) => {
    // the text as typed (the request carries it trimmed): a success clears it, a note typed meanwhile stays
    const typed = replies[id];
    const sent = await act(id, "reply", () => api.reply(id, { note }));
    if (sent) setReplies((r) => (r[id] === typed ? without(r, id) : r));
    return sent;
  };

  /** What was typed in the request form (see the request view below). */
  const [draft, setDraft] = useState<RequestValues | undefined>(undefined);

  /**
   * Sends a request. The form that sent it shows the outcome and opens the new
   * quote, so a late answer never reaches a form opened afterwards.
   */
  const request = async (body: QuoteRequest): Promise<RequestOutcome> => {
    const epoch = accessLost.current;
    // the draft as sent: a success clears it even if the form was left meanwhile, but not a newer draft
    const sent = draft;
    const result = await api.request(body);
    if (accessLost.current !== epoch) return { kind: "failed", failure: blocked ?? "failSession" };
    if (result.kind !== "ok") {
      const failure = failureKey(result);
      checkSession(failure);
      /*
       * Denied: the permission the form was shown with may be out of date.
       * The list is read again for the current one; the form keeps what was
       * typed and its submit waits until the answer arrives.
       */
      if (failure === "failDenied" && list !== null) {
        setRequestRecheck(true);
        void runQuery(queryRef.current);
      }
      return { kind: "failed", failure };
    }
    const quote = result.data;
    setDraft((d) => (d === sent ? undefined : d));
    nextTicket(quote.id);
    setDetails((d) => ({ ...d, [quote.id]: { status: "ready", quote, stale: false, checking: false } }));
    if (list !== null) void runQuery(queryRef.current);
    return { kind: "ok", id: quote.id };
  };

  const back = () => {
    setDetailProblem({});
    go({ name: "list" });
  };

  /*
   * The list must be read again, with access, before a quote or the request
   * form shows. Focus stays on Try again while it is on its way (and if it
   * fails), and moves to the shown view's heading only when a success
   * replaces the retry view.
   */
  const retryList = () => {
    focusAfterRetry.current = true;
    void runQuery(queryRef.current);
  };

  /*
   * What was typed in the request form: kept while the form is away (a lost
   * session closes it; Back leaves it) and given back when it opens again.
   * Cancel and a successful request clear it. setDraft is stable, so the
   * form saves only when its values change.
   */
  if (view.name === "request") {
    if (blocked !== null)
      return (
        <Failed
          heading={REQUEST_HEADING}
          title={t("requestTitle")}
          failure={blocked}
          kept="requestClosed"
          onBack={back}
          onRetry={retryList}
          loading={listLoading}
        />
      );
    return (
      <RequestForm
        permission={list?.request ?? null}
        checking={requestRecheck}
        onSubmit={request}
        onRequested={(id) => {
          setDraft(undefined);
          go({ name: "detail", id });
        }}
        onCancel={() => {
          setDraft(undefined);
          back();
        }}
        draft={draft}
        onDraft={setDraft}
      />
    );
  }

  if (view.name === "detail") {
    if (blocked !== null)
      return (
        <Failed
          heading={DETAIL_HEADING}
          title={t("detailFailedTitle")}
          failure={blocked}
          kept="noRowsShown"
          onBack={back}
          onRetry={retryList}
          loading={listLoading}
        />
      );
    if (entry === undefined) return <DetailLoading onBack={back} />;
    // dropping the entry reads the quote again; focus waits for its heading, as the Retry button goes away
    /*
     * A failed read is dropped (its view gives way to the loading heading,
     * which takes focus). A stale copy stays mounted while it is read again,
     * so nothing typed in it is lost.
     */
    const retry = () => {
      if (entry.status === "failed") {
        pendingFocus.current = DETAIL_HEADING;
        setDetails((d) => without(d, view.id));
      }
      setRetries((n) => n + 1);
    };
    // neutral wording: a quote that could not be read says nothing about the request it belongs to
    if (entry.status === "failed")
      return (
        <Failed
          heading={DETAIL_HEADING}
          title={t("detailFailedTitle")}
          failure={entry.failure}
          onBack={back}
          onRetry={retry}
        />
      );
    const quote = entry.quote;
    return (
      <QuoteDetailView
        key={quote.id}
        quote={quote}
        busy={detailBusy[quote.id] ?? null}
        problem={detailProblem[quote.id] ?? null}
        stale={entry.stale}
        checking={entry.checking}
        onRefresh={retry}
        onBack={back}
        onReply={(note) => sendReply(quote.id, note)}
        replyDraft={replies[quote.id] ?? ""}
        onReplyDraft={(note) => setReplies((r) => ({ ...r, [quote.id]: note }))}
        onWithdraw={() => void act(quote.id, "withdraw", () => api.withdraw(quote.id))}
        onRetryDocument={() => void act(quote.id, "retryDocument", () => api.retryDocument(quote.id))}
      />
    );
  }

  return (
    <QuoteList
      list={list}
      query={query}
      onQuery={changeQuery}
      loading={listLoading}
      failure={listFailure}
      onOpen={(id) => go({ name: "detail", id })}
      onRequest={() => go({ name: "request" })}
    />
  );
}

/** A record without one key, for per-quote state. */
function without<V>(record: Readonly<Record<string, V>>, id: string): Readonly<Record<string, V>> {
  return Object.fromEntries(Object.entries(record).filter(([key]) => key !== id));
}

/**
 * A detail still being read: Back and the heading are there at once, so focus
 * moves to the view as soon as it opens rather than waiting for the answer.
 */
function DetailLoading({ onBack }: Readonly<{ onBack: () => void }>) {
  const t = useTranslations("Quotes");
  return (
    <div className="grid gap-4">
      <BackButton onBack={onBack} />
      {/* tabIndex -1: focus moves here when the detail opens; it is not a tab stop */}
      <h2 id={DETAIL_HEADING} tabIndex={-1} className="text-[17px] font-semibold">
        {t("loadingQuote")}
      </h2>
      <Skeleton />
    </div>
  );
}

type FailedProps = Readonly<{
  /** the view's heading id, so focus lands on it as for the view it stands in for */
  heading: string;
  title: string;
  failure: FailureKey;
  kept?: Kept;
  onBack: () => void;
  onRetry: () => void;
  /** a read started by Try again is on its way: the button says so and waits (stays focusable) */
  loading?: boolean;
}>;

/** Each failure drawn as the state it is: missing, refused, or not loaded. */
function failedKind(failure: FailureKey): StateKind {
  if (failure === "failNotFound") return "notFound";
  if (failure === "failSession" || failure === "failDenied") return "noAccess";
  return "loadFailed";
}

/** A quote or the request form that cannot be shown (missing, denied, signed out, unavailable): why, and a way back or to try again. */
function Failed({ heading, title, failure, kept, onBack, onRetry, loading = false }: FailedProps) {
  const t = useTranslations("Quotes");
  const tCommon = useTranslations("Common");
  return (
    <div className="grid max-w-3xl gap-3">
      <BackButton onBack={onBack} />
      <Land immediate className="cb-pane p-6 max-sm:p-5" aria-labelledby={heading}>
        {/* focus moves to the heading when the view opens */}
        <StatePanel
          kind={failedKind(failure)}
          live
          headingId={heading}
          focusableHeading
          title={title}
          description={problemText({ t, failure, kept, change: false })}
          actions={<RetryButton label={tCommon("retry")} busy={loading} busyLabel={t("loading")} onRetry={onRetry} />}
        />
      </Land>
    </div>
  );
}
