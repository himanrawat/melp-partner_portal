"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { CustomerDetail, CustomerListResponse } from "@melp/contracts/draft";
import { CustomerDetailView, DetailFailed, DetailLoading } from "./customer-detail";
import { CustomerList } from "./customer-list";
import { customersApi, type CustomerQuery, type CustomersApi } from "./customers-api";
import { failureKey, listFailureKey, type FailureKey } from "./customers-model";
import { DETAIL_HEADING, LIST_HEADING, Skeleton, Unavailable } from "./customers-parts";
import { useFocusRecovery } from "../layout/use-focus-recovery";
import type { ApiResult } from "../../lib/api/result";

/**
 * What the Customers page shows. `ready` with `data: null` means there is no
 * customers source yet (before backend phase B-5): the page explains the
 * pilot and shows no customer data.
 */
export type CustomersState =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; data: CustomerListResponse | null }>
  | Readonly<{ status: "error"; lastRefreshedAt: string | null }>;

export type CustomersViewProps = Readonly<{
  state: CustomersState;
  onRetry?: () => void;
  /** Replaced in the development preview; production uses the API. */
  api?: CustomersApi;
}>;

export function CustomersView({ state, onRetry, api = customersApi }: CustomersViewProps) {
  if (state.status === "loading") return <Skeleton />;
  if (state.status === "error") return <Unavailable lastRefreshedAt={state.lastRefreshedAt} onRetry={onRetry} />;
  return <Customers initial={state.data} api={api} />;
}

/** A list answer that says customer access is gone (signed out, denied, or no pilot grant), or null. */
function accessLoss(result: ApiResult<CustomerListResponse>): FailureKey | null {
  if (result.kind === "ok") return result.data.access.granted ? null : "failDenied";
  const failure = listFailureKey(result);
  return failure === "failSession" || failure === "failDenied" ? failure : null;
}

/** Search waits for a pause in typing before asking the API. */
const SEARCH_PAUSE_MS = 300;

/** The open customer lives in the URL (?customer=…), so it can be linked to and Back works. */
function useOpenCustomer(): [string | null, (id: string | null) => void] {
  const id = useSearchParams().get("customer");
  const open = (next: string | null) => {
    window.history.pushState(
      null,
      "",
      next === null ? window.location.pathname : `?${new URLSearchParams({ customer: next }).toString()}`,
    );
  };
  return [id === "" ? null : id, open];
}

type DetailEntry =
  Readonly<{ status: "ready"; customer: CustomerDetail }> | Readonly<{ status: "failed"; failure: FailureKey }>;

function Customers({ initial, api }: Readonly<{ initial: CustomerListResponse | null; api: CustomersApi }>) {
  const [linkedId, open] = useOpenCustomer();
  const [list, setList] = useState(initial);
  /*
   * Without a customer source (before B-5) the pilot grant is unknown, so a
   * link to a customer shows the list's explanation and reads nothing.
   */
  const openId = list === null ? null : linkedId;
  /** Successful list reads so far: each one reads the open customer again, as its assignment may have changed. */
  const [listReads, setListReads] = useState(0);
  const [query, setQuery] = useState<CustomerQuery>({ status: null, q: "" });
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<FailureKey | null>(null);
  const [details, setDetails] = useState<Readonly<Record<string, DetailEntry>>>({});
  const latestList = useRef(0);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /*
   * When the open customer changes (a row, Back or Forward), focus goes to the
   * new view's heading once it has rendered, so keyboard and screen-reader
   * users know where they are.
   */
  const shown = useRef(openId);
  const pendingFocus = useRef<string | null>(null);
  useEffect(() => {
    if (shown.current !== openId) {
      shown.current = openId;
      pendingFocus.current = openId === null ? LIST_HEADING : DETAIL_HEADING;
    }
    const target = pendingFocus.current === null ? null : document.getElementById(pendingFocus.current);
    if (target === null) return;
    target.focus();
    pendingFocus.current = null;
  });
  useFocusRecovery(openId === null ? LIST_HEADING : DETAIL_HEADING);

  /**
   * Counts list answers and losses of customer access (a failed list read, a
   * list without the grant, a lost session or a denied detail). A detail read
   * started before the newest of them is ignored when it arrives: checked at
   * once, not when React next renders, so a refreshed list that no longer
   * assigns a customer is never followed by that customer's older read.
   */
  const detailGeneration = useRef(0);
  /**
   * Drops every customer read so far and any still on its way. An open detail
   * is replaced by a failure view, so its heading takes focus.
   */
  const forgetCustomers = () => {
    detailGeneration.current += 1;
    setDetails({});
    if (shown.current !== null) pendingFocus.current = DETAIL_HEADING;
  };

  /**
   * Asks for the list again; only the newest answer is shown. A failed or
   * denied read, or an answer without the pilot grant, removes every
   * customer from the screen (docs/PHASES.md: no customer data on a denied or
   * unavailable read), list and details alike, and keeps the controls. No
   * detail is read or shown again until a list read succeeds with the grant.
   */
  /** Set by the list's Try again, so only that retry (not a filter change) moves focus when it succeeds. */
  const focusListOnSuccess = useRef(false);
  const runQuery = async (next: CustomerQuery) => {
    latestList.current += 1;
    const ticket = latestList.current;
    setLoading(true);
    const result = await api.list(next);
    if (ticket !== latestList.current) {
      // a superseded answer is not shown, but one that says access is gone still removes every customer
      const lost = accessLoss(result);
      if (lost !== null) {
        setFailure(lost);
        forgetCustomers();
      }
      return;
    }
    setLoading(false);
    const focusList = focusListOnSuccess.current;
    focusListOnSuccess.current = false;
    if (result.kind === "ok") {
      setList(result.data);
      setFailure(null);
      // assignments may have changed: a customer read before must be read again (an open one is, at once,
      // and a read of it still on its way is ignored, as the effect below starts over)
      detailGeneration.current += 1;
      setDetails({});
      setListReads((n) => n + 1);
      if (focusList && shown.current === null) pendingFocus.current = LIST_HEADING;
      if (!result.data.access.granted) {
        forgetCustomers();
        // the filters (or Try again) that had focus give way to the pilot explanation: its heading takes focus
        if (shown.current === null) pendingFocus.current = LIST_HEADING;
      }
      return;
    }
    setFailure(listFailureKey(result));
    forgetCustomers();
  };

  const changeQuery = (change: Partial<CustomerQuery>) => {
    const next = { ...query, ...change };
    setQuery(next);
    // an answer for the previous filters must not replace these, nor move focus away from them
    latestList.current += 1;
    focusListOnSuccess.current = false;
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
   * A customer opened by a row, a link or Back is fetched once and kept for
   * this visit. A failed read drops every other customer read earlier; a
   * lost session or access also marks the list failed, so no customer data
   * stays reachable until a fresh read succeeds.
   */
  const entry = openId === null ? undefined : details[openId];
  /** Why no customer may be shown now: the list failed or came back without the grant. */
  let blocked: FailureKey | null = failure;
  if (blocked === null && list !== null && !list.access.granted) blocked = "failDenied";
  useEffect(() => {
    if (openId === null || entry !== undefined || blocked !== null) return;
    let live = true;
    const generation = detailGeneration.current;
    void api.get(openId).then((result) => {
      const failure = result.kind === "ok" ? null : failureKey(result);
      // a lost session or access removes every customer, even if this read was superseded or the person left it
      if (failure === "failSession" || failure === "failDenied") {
        // an answer for the list still on its way predates this failure: drop it
        latestList.current += 1;
        setLoading(false);
        setFailure(failure);
        forgetCustomers();
        return;
      }
      if (!live || generation !== detailGeneration.current) return;
      if (result.kind === "ok") {
        setDetails((d) => ({ ...d, [openId]: { status: "ready", customer: result.data } }));
        return;
      }
      // a missing or unreachable customer says nothing about the others
      setDetails({ [openId]: { status: "failed", failure: failureKey(result) } });
    });
    return () => {
      live = false;
    };
  }, [api, openId, entry, blocked, listReads]);

  if (openId !== null) {
    const back = () => open(null);
    if (blocked !== null) {
      // the list must be read again, with the grant, before any customer shows
      const retry = () => {
        pendingFocus.current = DETAIL_HEADING;
        void runQuery(query);
      };
      return <DetailFailed failure={blocked} onBack={back} onRetry={retry} />;
    }
    if (entry === undefined) return <DetailLoading onBack={back} />;
    if (entry.status === "failed") {
      // dropping the failed entry reads the customer again
      const retry = () => {
        pendingFocus.current = DETAIL_HEADING;
        setDetails((d) => Object.fromEntries(Object.entries(d).filter(([id]) => id !== openId)));
      };
      return <DetailFailed failure={entry.failure} onBack={back} onRetry={retry} />;
    }
    return <CustomerDetailView customer={entry.customer} onBack={back} />;
  }

  return (
    <CustomerList
      list={list}
      query={query}
      onQuery={changeQuery}
      loading={loading}
      failure={failure}
      onRetry={() => {
        // Try again goes away with the failure: when the list comes back, its heading takes focus
        focusListOnSuccess.current = true;
        void runQuery(query);
      }}
      onOpen={(id) => open(id)}
    />
  );
}
