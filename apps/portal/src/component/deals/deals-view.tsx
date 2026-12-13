"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { ApiResult } from "../../lib/api/result";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  DealKindSchema,
  type DealDetail,
  type DealKind,
  type DealListResponse,
  type DealSummary,
  type RegisterRequest,
} from "@melp/contracts";
import { DealList } from "./deal-list";
import { DealDetailView, BackButton, DETAIL_HEADING, type DetailAction } from "./deal-detail";
import { dealsApi, type DealQuery, type DealsApi } from "./deals-api";
import { failureKey, listFailureKey, toSummary, withFavorite, without, type FailureKey } from "./deals-model";
import { Land } from "../../components/corbel/components/land";
import { RetryButton } from "../state/retry-button";
import { StatePanel } from "../state/state-panel";
import type { StateKind } from "../state/state-kind";
import { LIST_HEADING, NoAccess, problemText, Skeleton, Unavailable } from "./deals-parts";
import { REGISTER_HEADING, RegisterForm, type RegisterOutcome } from "./register-form";
import { useFocusRecovery } from "../layout/use-focus-recovery";
import { nextListFailure } from "../../lib/api/failure";
import type { Values } from "./register-fields";

/**
 * What the Deals page shows, from GET /deals (deals-source.ts). `ready` with
 * `data: null` means nothing is known about the account's records yet (the
 * development preview's "not connected" case): the page explains
 * registration, and a registration can be tried. `noAccess`: this role may
 * not see deals.
 */
export type DealsState =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; data: DealListResponse | null }>
  | Readonly<{ status: "noAccess" }>
  | Readonly<{ status: "error"; lastRefreshedAt: string | null }>;

export type DealsViewProps = Readonly<{
  state: DealsState;
  onRetry?: () => void;
  /** Replaced in the development preview; production uses the API. */
  api?: DealsApi;
}>;

export function DealsView({ state, onRetry, api = dealsApi }: DealsViewProps) {
  if (state.status === "loading") return <Skeleton />;
  if (state.status === "error") return <Unavailable lastRefreshedAt={state.lastRefreshedAt} onRetry={onRetry} />;
  if (state.status === "noAccess") return <NoAccess />;
  return <Deals initial={state.data} api={api} />;
}

/**
 * How often the page's clock moves on, so a protection countdown left open
 * stays right; the count is in whole days, so hourly is enough. The clock also
 * moves on whenever the page is shown again.
 */
const CLOCK_TICK_MS = 3_600_000;

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, CLOCK_TICK_MS);
    const onShow = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, []);
  return now;
}

/** Search waits for a pause in typing before asking the API. */
const SEARCH_PAUSE_MS = 300;

type View =
  | Readonly<{ name: "list" }>
  | Readonly<{ name: "detail"; id: string }>
  | Readonly<{ name: "register"; kind: DealKind }>;

/** The view lives in the URL (?deal=… or ?register=…), so it can be linked to and Back works. */
function useView(): [View, (next: View) => void] {
  const params = useSearchParams();
  const id = params.get("deal");
  const register = DealKindSchema.safeParse(params.get("register"));
  let view: View = { name: "list" };
  if (id) view = { name: "detail", id };
  else if (register.success) view = { name: "register", kind: register.data };

  const go = (next: View) => {
    const search = new URLSearchParams();
    if (next.name === "detail") search.set("deal", next.id);
    if (next.name === "register") search.set("register", next.kind);
    const query = search.toString();
    window.history.pushState(null, "", query === "" ? window.location.pathname : `?${query}`);
  };
  return [view, go];
}

/**
 * `stale`: the last refresh could not reach the API, so the copy on screen may
 * be out of date; its actions wait until a refresh succeeds.
 */
type DetailEntry =
  | Readonly<{
      status: "ready";
      deal: DealDetail;
      stale: boolean;
      /** a read of it is on its way: its actions wait for the answer */ checking: boolean;
    }>
  | Readonly<{ status: "failed"; failure: FailureKey }>;
type DetailProblem = Readonly<{ action: DetailAction; failure: FailureKey }>;

const HEADINGS: Readonly<Record<View["name"], string>> = {
  list: LIST_HEADING,
  detail: DETAIL_HEADING,
  register: REGISTER_HEADING,
};

/** The heading of the view a viewKey names. */
function headingOf(key: string): string {
  if (key.startsWith("detail:")) return DETAIL_HEADING;
  if (key.startsWith("register:")) return REGISTER_HEADING;
  return LIST_HEADING;
}

/** One string per view, so a change of view (by a link, Back or Forward) can be noticed. */
function viewKey(view: View): string {
  if (view.name === "detail") return `detail:${view.id}`;
  if (view.name === "register") return `register:${view.kind}`;
  return "list";
}

function Deals({ initial, api }: Readonly<{ initial: DealListResponse | null; api: DealsApi }>) {
  const t = useTranslations("Deals");
  const [view, go] = useView();
  const key = viewKey(view);
  /*
   * When the view changes, by a button here or by Back and Forward, focus goes
   * to the new view's heading so keyboard and screen-reader users know where
   * they are. A detail may still be loading, so the heading is focused once it
   * has rendered. `focusIfLost` covers a row that disappears under focus (a
   * record unfavorited on the Favorites tab).
   */
  const shownView = useRef(key);
  const pendingFocus = useRef<string | null>(null);
  const focusIfLost = useRef(false);
  useEffect(() => {
    if (shownView.current !== key) {
      shownView.current = key;
      pendingFocus.current = HEADINGS[view.name];
    }
    // only the list can drop a focused row; a detail still loading keeps its own pending heading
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
  const [query, setQuery] = useState<DealQuery>({ tab: "outbound", status: null, q: "" });
  /** The query on screen, for answers that arrive after it changed. */
  const queryRef = useRef(query);
  const [listLoading, setListLoading] = useState(false);
  const [listFailure, setListFailure] = useState<FailureKey | null>(null);
  const [favoriteBusy, setFavoriteBusy] = useState<ReadonlySet<string>>(new Set());
  const [favoriteProblem, setFavoriteProblem] = useState<Readonly<Record<string, FailureKey>>>({});
  /**
   * Records with a request on its way, from the list or the detail: one guard
   * per record, so a second change cannot race the first, and a detail
   * refresh that lands meanwhile is ignored.
   */
  const inFlight = useRef<Set<string>>(new Set());
  /**
   * The newest detail read or change per record: a read applies only if no
   * newer read or change for that record started after it, so a read that was
   * already on its way when an action began never replaces the action's result.
   */
  const detailTickets = useRef<Map<string, number>>(new Map());
  const nextTicket = (id: string) => {
    const ticket = (detailTickets.current.get(id) ?? 0) + 1;
    detailTickets.current.set(id, ticket);
    return ticket;
  };
  /** Stars sent but not yet answered: a list answer that predates them shows them as sent, not as they were. */
  const pendingFavorites = useRef<Map<string, boolean>>(new Map());
  /**
   * Counts losses of access (a list read signed out or denied) and keeps the
   * latest reason: a change sent before a loss is not shown or cached when its
   * answer arrives after it.
   */
  const accessLost = useRef<{ epoch: number; failure: FailureKey }>({ epoch: 0, failure: "failDenied" });
  /** Bumped by Retry, so the detail is read again even when nothing else changed. */
  const [retries, setRetries] = useState(0);
  const [details, setDetails] = useState<Readonly<Record<string, DetailEntry>>>({});
  // keyed by record, so an action still running on one deal never shows on another
  const [detailBusy, setDetailBusy] = useState<Readonly<Record<string, DetailAction>>>({});
  const [detailProblem, setDetailProblem] = useState<Readonly<Record<string, DetailProblem>>>({});
  /** Notes typed for Melp, by record: kept across refreshes and failed sends, cleared once sent. */
  const [notes, setNotes] = useState<Readonly<Record<string, string>>>({});
  const now = useNow();
  const latestList = useRef(0);
  /** Set by Try again: the shown view's heading takes focus once the list comes back (see retryList). */
  const focusAfterRetry = useRef(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /**
   * Asks for the list again; only the newest answer is shown, and a failure
   * keeps the previous list. Any answer may drop the row that has focus, so
   * focus then goes to the list heading.
   */
  const runQuery = async (next: DealQuery) => {
    latestList.current += 1;
    const ticket = latestList.current;
    setListLoading(true);
    const result = await api.list(next);
    if (ticket !== latestList.current) return;
    setListLoading(false);
    const focusHeading = focusAfterRetry.current;
    focusAfterRetry.current = false;
    if (result.kind === "ok") {
      // the retry view gives way to the list (or the form): its heading takes focus
      if (focusHeading) pendingFocus.current = headingOf(shownView.current);
      let data = result.data;
      for (const [id, favorite] of pendingFavorites.current) data = withFavorite(data, id, favorite);
      setList(data);
      setListFailure(null);
      // a star whose outcome was unknown is settled by this fresh list: its row now shows the real value
      setFavoriteProblem((p) => Object.fromEntries(Object.entries(p).filter(([, f]) => f !== "failUnavailable")));
      // set with the update, so the render that may remove a focused row sees it
      focusIfLost.current = true;
      return;
    }
    const failure = listFailureKey(result);
    setListFailure((current) => nextListFailure(current, failure));
    if (failure === "failSession" || failure === "failDenied") loseAccess(failure);
  };

  /**
   * Signed out or denied: the records may no longer be this person's. DealList
   * hides the rows; every cached deal becomes that failure (an open detail
   * shows it, with Back and Try again), and reads still on their way are
   * ignored when they arrive.
   */
  const loseAccess = (failure: FailureKey) => {
    accessLost.current = { epoch: accessLost.current.epoch + 1, failure };
    for (const id of detailTickets.current.keys()) nextTicket(id);
    // the open record too, even if its first read has not arrived: it would otherwise wait on a skeleton
    const open = shownView.current.startsWith("detail:") ? shownView.current.slice("detail:".length) : null;
    const ids = (d: Readonly<Record<string, DetailEntry>>) =>
      open === null ? Object.keys(d) : [...new Set([...Object.keys(d), open])];
    setDetails((d) => Object.fromEntries(ids(d).map((id) => [id, { status: "failed", failure }])));
    if (open !== null) pendingFocus.current = DETAIL_HEADING;
  };

  /**
   * A signed-out answer to any request (a detail read, an action, a star or a
   * registration) ends the session for every record, so the list is hidden
   * as for a signed-out list read, and a list read on its way is dropped. A
   * denial of one record may be about that record only, so it stays local.
   */
  const checkSession = (failure: FailureKey) => {
    if (failure !== "failSession") return;
    latestList.current += 1;
    setListLoading(false);
    setListFailure(failure);
    loseAccess(failure);
  };
  const checkSessionOfRead = useEffectEvent(checkSession);
  /**
   * A fresh copy read after a failed change: the change may have gone through
   * (an interrupted answer), so the list is read again too, superseding any
   * older list request, and the row, tab and counts follow the copy.
   */
  const refreshListAfterFailedChange = useEffectEvent((id: string) => {
    if (detailProblem[id] !== undefined && list !== null) void runQuery(queryRef.current);
  });

  /**
   * Try again reads the list; focus stays on the button while it is on its
   * way (and if it fails), and moves to the shown view's heading only when a
   * success replaces the retry view.
   */
  const retryList = () => {
    focusAfterRetry.current = true;
    void runQuery(queryRef.current);
  };

  const changeQuery = (change: Partial<DealQuery>) => {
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
   * A detail is read again every time it is opened (and on retry), so a
   * review, status or permitted action changed by Melp shows; a copy already
   * here stays on screen meanwhile. An answer that arrives after leaving the
   * record, or after a newer read or change of it started, is ignored.
   */
  const openId = view.name === "detail" ? view.id : null;
  const entry = openId === null ? undefined : details[openId];
  /*
   * Each read below is keyed by the record and the retry count. When a new
   * read is due, a copy already here is marked as checking in this render
   * (before it paints), so its actions and links wait for the answer.
   */
  const readKey = openId === null ? null : `${openId}#${retries}`;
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
    if (openId === null) return;
    let live = true;
    // inline rather than nextTicket(), so the effect depends only on the ref
    const ticket = (detailTickets.current.get(openId) ?? 0) + 1;
    detailTickets.current.set(openId, ticket);
    const epoch = accessLost.current.epoch;
    void api.get(openId).then((result) => {
      // a signed-out answer ends the session even if the person has left this deal (not if access was already lost since)
      if (result.kind !== "ok" && accessLost.current.epoch === epoch) checkSessionOfRead(failureKey(result));
      if (!live || inFlight.current.has(openId) || detailTickets.current.get(openId) !== ticket) return;
      // the record's controls go away with the copy (signed out, denied, missing): focus its failed view's heading
      if (result.kind !== "ok" && failureKey(result) !== "failUnavailable") pendingFocus.current = DETAIL_HEADING;
      // a change whose outcome was unknown (an outage) is settled by this fresh copy: its message goes
      if (result.kind === "ok") {
        refreshListAfterFailedChange(openId);
        setDetailProblem((p) => (p[openId]?.failure === "failUnavailable" ? without(p, openId) : p));
      }
      setDetails((d) => {
        if (result.kind === "ok")
          return { ...d, [openId]: { status: "ready", deal: result.data, stale: false, checking: false } };
        const failure = failureKey(result);
        const shown = d[openId];
        /*
         * Only an unreachable API keeps a copy already on screen, marked stale.
         * A signed-out, denied or missing answer means the record may no longer
         * be the person's to see, so the copy goes.
         */
        if (failure === "failUnavailable" && shown?.status === "ready")
          return { ...d, [openId]: { ...shown, stale: true, checking: false } };
        return { ...d, [openId]: { status: "failed", failure } };
      });
    });
    return () => {
      live = false;
    };
  }, [api, openId, retries]);

  /**
   * Keeps the cached detail and its list row in step with what the API
   * returned, then asks for the active list again: the change may move the
   * record out of the tab, status filter or search, and a list answer already
   * on its way may predate it (the new request supersedes it).
   */
  const remember = (deal: DealDetail) => {
    // a read started while this change was on its way predates it: it must not replace this answer
    nextTicket(deal.id);
    if (list !== null) void runQuery(queryRef.current);
    setDetails((d) => ({ ...d, [deal.id]: { status: "ready", deal, stale: false, checking: false } }));
    setList((current) => {
      if (current === null) return current;
      const row = toSummary(deal);
      const known = current.items.some((d) => d.id === deal.id);
      const merged = known ? withFavorite(current, deal.id, deal.favorite) : current;
      return { ...merged, items: merged.items.map((d) => (d.id === deal.id ? row : d)) };
    });
  };

  const markFavorite = (id: string, on: boolean) =>
    setFavoriteBusy((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  /**
   * Shows the star at once; puts back only this record's star if the change
   * fails, so other records changed meanwhile keep theirs. On success the list
   * is asked for again (remember), as the record may have left the tab.
   */
  const toggleFavorite = async (item: DealSummary) => {
    if (inFlight.current.has(item.id)) return;
    inFlight.current.add(item.id);
    nextTicket(item.id);
    const wanted = !item.favorite;
    pendingFavorites.current.set(item.id, wanted);
    setFavoriteProblem((p) => without(p, item.id));
    setList((current) => (current === null ? current : withFavorite(current, item.id, wanted)));
    markFavorite(item.id, true);
    const epoch = accessLost.current.epoch;
    const result = await api.setFavorite(item.id, wanted);
    inFlight.current.delete(item.id);
    pendingFavorites.current.delete(item.id);
    markFavorite(item.id, false);
    if (accessLost.current.epoch !== epoch) return;
    if (result.kind !== "ok") {
      // undo only this request's own star: a list answer that arrived meanwhile may carry a newer value
      setList((current) => {
        const row = current?.items.find((d) => d.id === item.id);
        return current === null || row?.favorite !== wanted ? current : withFavorite(current, item.id, item.favorite);
      });
      setFavoriteProblem((p) => ({ ...p, [item.id]: failureKey(result) }));
      // a read of this deal's detail that arrived while the star was sending was set aside: read it again if it is open
      if (shownView.current === `detail:${item.id}`) setRetries((n) => n + 1);
      checkSession(failureKey(result));
      if (accessLost.current.epoch === epoch && list !== null) void runQuery(queryRef.current);
      return;
    }
    remember(result.data);
  };

  /** Runs one action on a record; its busy state and failure stay with that record. Resolves true on success. */
  const act = async (
    id: string,
    action: DetailAction,
    call: () => Promise<ApiResult<DealDetail>>,
  ): Promise<boolean> => {
    if (inFlight.current.has(id)) return false;
    inFlight.current.add(id);
    nextTicket(id);
    setDetailProblem((p) => without(p, id));
    setDetailBusy((b) => ({ ...b, [id]: action }));
    const epoch = accessLost.current.epoch;
    const result = await call();
    inFlight.current.delete(id);
    setDetailBusy((b) => without(b, id));
    // access was lost while this was sending: its answer is neither cached nor shown
    if (accessLost.current.epoch !== epoch) return false;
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

  /**
   * What was typed in the registration form, by kind: kept while the form is
   * away (a lost session closes it; Back leaves it) and given back when it
   * opens again. Cancel and a successful registration clear it.
   */
  const [drafts, setDrafts] = useState<Readonly<Partial<Record<DealKind, Values>>>>({});
  const draftKind = view.name === "register" ? view.kind : null;
  const saveDraft = useCallback(
    (values: Values) => {
      if (draftKind !== null) setDrafts((d) => ({ ...d, [draftKind]: values }));
    },
    [draftKind],
  );
  const clearDraft = (kind: DealKind) => setDrafts((d) => without(d, kind));

  /**
   * Sends a registration. The form that sent it shows the outcome and opens
   * the new record, so a late answer never reaches a form opened afterwards.
   */
  const register = async (request: RegisterRequest): Promise<RegisterOutcome> => {
    const epoch = accessLost.current.epoch;
    // the draft as sent: a success clears it even if the form was left meanwhile, but not a newer draft
    const sent = drafts[request.kind];
    const result = await api.register(request);
    if (accessLost.current.epoch !== epoch) return { kind: "failed", failure: accessLost.current.failure };
    if (result.kind !== "ok") {
      checkSession(failureKey(result));
      return { kind: "failed", failure: failureKey(result) };
    }
    const deal = result.data;
    setDrafts((d) => (d[request.kind] === sent ? without(d, request.kind) : d));
    setDetails((d) => ({ ...d, [deal.id]: { status: "ready", deal, stale: false, checking: false } }));
    // the API decides where the new record belongs (tab, filter, search, counts)
    if (list !== null) void runQuery(queryRef.current);
    return { kind: "ok", id: deal.id };
  };

  const back = () => {
    setDetailProblem({});
    go({ name: "list" });
  };

  // a record's star in the list waits while any request for it is on its way, including one sent from its detail
  const rowBusy = new Set([...favoriteBusy, ...Object.keys(detailBusy)]);

  /*
   * After a lost session or access nothing may be registered until a read
   * succeeds: the form gives way to the reason. Without a list source
   * (before B-4) eligibility is unknown, so the form offers both kinds and
   * the API decides.
   */
  if (view.name === "register") {
    if (listFailure === "failSession" || listFailure === "failDenied") {
      return (
        <Failed
          heading={REGISTER_HEADING}
          title={t(`registerTitle_${view.kind}`)}
          failure={listFailure}
          kept="registrationClosed"
          onBack={back}
          onRetry={retryList}
          loading={listLoading}
        />
      );
    }
    return (
      <RegisterForm
        key={view.kind}
        kind={view.kind}
        eligibility={list?.eligibility ?? null}
        onKind={(kind) => go({ name: "register", kind })}
        onSubmit={register}
        onRegistered={(id) => {
          clearDraft(view.kind);
          go({ name: "detail", id });
        }}
        onCancel={() => {
          clearDraft(view.kind);
          back();
        }}
        draft={drafts[view.kind]}
        onDraft={saveDraft}
      />
    );
  }

  if (view.name === "detail") {
    if (entry === undefined) return <DetailLoading onBack={back} />;
    // dropping the entry fetches the detail again; focus waits for its heading, as the Retry button goes away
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
    if (entry.status === "failed") {
      return (
        <Failed
          heading={DETAIL_HEADING}
          title={t("detailFailedTitle")}
          failure={entry.failure}
          kept="kept"
          onBack={back}
          onRetry={retry}
        />
      );
    }
    const deal = entry.deal;
    return (
      <DealDetailView
        key={deal.id}
        deal={deal}
        now={now}
        // a star sent from the list is on its way too: the detail's controls wait for it
        busy={detailBusy[deal.id] ?? (favoriteBusy.has(deal.id) ? "favorite" : null)}
        problem={detailProblem[deal.id] ?? null}
        stale={entry.stale}
        checking={entry.checking}
        onRefresh={retry}
        onBack={back}
        onAddInfo={async (note) => {
          const sent = await act(deal.id, "addInfo", () => api.addInfo(deal.id, { note }));
          if (sent) setNotes((n) => without(n, deal.id));
          return sent;
        }}
        noteDraft={notes[deal.id] ?? ""}
        onNoteDraft={(note) => setNotes((n) => ({ ...n, [deal.id]: note }))}
        onExtend={() => act(deal.id, "extend", () => api.requestExtension(deal.id))}
        onWorkspace={() => act(deal.id, "workspace", () => api.createWorkspace(deal.id))}
        onFavorite={() => void act(deal.id, "favorite", () => api.setFavorite(deal.id, !deal.favorite))}
      />
    );
  }

  return (
    <DealList
      list={list}
      query={query}
      onQuery={changeQuery}
      loading={listLoading}
      failure={listFailure}
      onRetry={retryList}
      rowBusy={rowBusy}
      favoriteProblem={favoriteProblem}
      onOpen={(id) => go({ name: "detail", id })}
      onRegister={(kind) => go({ name: "register", kind })}
      onFavorite={(item) => void toggleFavorite(item)}
    />
  );
}

/**
 * A detail still being read: Back and the heading are there at once, so focus
 * moves to the view as soon as it opens rather than waiting for the answer.
 */
function DetailLoading({ onBack }: Readonly<{ onBack: () => void }>) {
  const t = useTranslations("Deals");
  return (
    <div className="grid gap-4">
      <BackButton onBack={onBack} />
      {/* tabIndex -1: focus moves here when the detail opens; it is not a tab stop */}
      <h2 id={DETAIL_HEADING} tabIndex={-1} className="text-[17px] font-semibold">
        {t("loadingDeal")}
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
  kept: "kept" | "registrationClosed";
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

/** A deal or the registration form that cannot be shown (missing, denied, signed out, unavailable): why, and a way back or to try again. */
function Failed({ heading, title, failure, kept, onBack, onRetry, loading = false }: FailedProps) {
  const t = useTranslations("Deals");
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
