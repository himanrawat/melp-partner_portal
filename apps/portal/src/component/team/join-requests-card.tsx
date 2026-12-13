"use client";

import { useState } from "react";
import type { BasicRole, JoinRequest } from "@melp/contracts";
import { useTranslations } from "next-intl";
import { Land } from "../../components/corbel/components/land";
import { SelectMenu } from "../form/select-menu";
import { useDateFormat } from "../format/use-date-format";
import { RowAlert } from "./members-card";
import { BASIC_ROLES, type FailureKey, type Problems } from "./team-model";

type Props = Readonly<{
  requests: readonly JoinRequest[];
  /** Melp allows the organization more members; without it, requests can only be declined. */
  allowMembers: boolean;
  /** Decisions that failed, by request id, each shown with its request. */
  problems: Problems;
  admins: readonly string[];
  onAccept: (request: JoinRequest, role: BasicRole) => void;
  onDecline: (request: JoinRequest) => void;
}>;

export const REQUESTS_HEADING_ID = "team-requests";

/** Id of a request's accept button, so focus can return to it when deciding fails. */
export function acceptButtonId(requestId: string): string {
  return `accept-${requestId}`;
}

/**
 * People from the company's email domain who signed up and ask to join
 * (ADR 0012). The admin chooses a basic role and accepts, or declines, which
 * closes that account. Hidden when there are none.
 */
export function JoinRequestsCard({ requests, allowMembers, problems, admins, onAccept, onDecline }: Props) {
  const t = useTranslations("Team");
  if (requests.length === 0) return null;
  return (
    <Land i={2} className="cb-pane p-5 max-sm:p-4" aria-labelledby={REQUESTS_HEADING_ID}>
      {/* tabIndex -1: focus lands here after a request is decided; it is not a tab stop. The shared focus-visible outline shows it. */}
      <h2 id={REQUESTS_HEADING_ID} tabIndex={-1} className="text-[17px] font-semibold tracking-[-0.015em]">
        {t("requestsTitle")}
      </h2>
      <p className="cb-faint mb-1 text-[12.5px]">{t(allowMembers ? "requestsBody" : "requestsNotAllowed")}</p>
      <ul className="grid">
        {requests.map((request) => (
          <Request
            key={request.id}
            request={request}
            allowMembers={allowMembers}
            problem={problems.get(request.id) ?? null}
            admins={admins}
            onAccept={onAccept}
            onDecline={onDecline}
          />
        ))}
      </ul>
    </Land>
  );
}

type RequestProps = Readonly<{
  request: JoinRequest;
  allowMembers: boolean;
  problem: FailureKey | null;
  admins: readonly string[];
  onAccept: (request: JoinRequest, role: BasicRole) => void;
  onDecline: (request: JoinRequest) => void;
}>;

function Request({ request, allowMembers, problem, admins, onAccept, onDecline }: RequestProps) {
  const t = useTranslations("Team");
  const tRoles = useTranslations("Roles");
  const fmt = useDateFormat();
  const [role, setRole] = useState<BasicRole>(BASIC_ROLES[0]);
  const roleId = `request-role-${request.id}`;
  const problemId = `${acceptButtonId(request.id)}-problem`;
  return (
    <li className="grid gap-3 border-t border-(--cb-line) py-3.5 first:border-t-0">
      <div className="min-w-0">
        <p className="truncate text-[14px] font-semibold" dir="auto">
          {request.name}
        </p>
        <p className="cb-muted truncate text-[12.5px]" dir="auto">
          {request.email}
        </p>
        <p className="cb-faint text-[12px]">
          <span className="cb-well me-1.5 inline-block rounded-full px-2 py-px text-[11.5px] font-semibold">
            {t("requestPending")}
          </span>
          <time dateTime={request.requestedAt}>{t("requested", { date: fmt.day(request.requestedAt) })}</time>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {allowMembers && (
          <>
            <label htmlFor={roleId} className="sr-only">
              {t("roleFor", { name: request.name })}
            </label>
            <SelectMenu
              id={roleId}
              size="sm"
              className="min-w-40"
              options={BASIC_ROLES.map((r) => ({ value: r, label: tRoles(r) }))}
              value={role}
              onChange={setRole}
            />
            <button
              id={acceptButtonId(request.id)}
              type="button"
              className="m-btn m-btn-ink h-8 px-3.5 text-[12.5px]"
              aria-describedby={problem ? problemId : undefined}
              onClick={() => onAccept(request, role)}
            >
              {t("accept")}
              <span className="sr-only"> {request.name}</span>
            </button>
          </>
        )}
        <button type="button" className="m-btn h-8 px-3.5 text-[12.5px]" onClick={() => onDecline(request)}>
          {t("decline")}
          <span className="sr-only"> {request.name}</span>
        </button>
      </div>
      {problem && <RowAlert id={problemId} failure={problem} admins={admins} />}
    </li>
  );
}
