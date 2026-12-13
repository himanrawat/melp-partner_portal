import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import {
  MeResponseSchema,
  MyOrganizationsResponseSchema,
  type MeResponse,
  type MemberOrganization,
} from "@melp/contracts";
import { redirect } from "../i18n/navigation";
import { apiGet } from "./api/server";

export type Account = { me: MeResponse; organizations: MemberOrganization[] };

export type AccountResult = { kind: "ok"; account: Account } | { kind: "unauthenticated" } | { kind: "unavailable" };

/**
 * Better Auth's default session cookie (apps/api keeps the defaults). Over
 * HTTPS it carries the `__Secure-` prefix.
 */
const SESSION_COOKIES = ["better-auth.session_token", "__Secure-better-auth.session_token"];

/**
 * The signed-in user and their partner accounts, read fresh from the API.
 * Called by every workspace page (not a layout: layouts are not re-rendered on
 * client navigation); `cache` makes it one pair of API calls per request.
 */
export const resolveAccount = cache(async (): Promise<AccountResult> => {
  const [me, orgs] = await Promise.all([
    apiGet("/me", MeResponseSchema),
    apiGet("/me/organizations", MyOrganizationsResponseSchema),
  ]);
  if (me.kind === "unauthenticated" || orgs.kind === "unauthenticated") return { kind: "unauthenticated" };
  if (me.kind !== "ok" || orgs.kind !== "ok") return { kind: "unavailable" };
  return { kind: "ok", account: { me: me.data, organizations: orgs.data.organizations } };
});

/**
 * resolveAccount for a page that needs a signed-in user: redirects to sign-in
 * (saying the session ended when there was one) and returns null on an outage.
 */
export async function requireAccount(): Promise<Account | null> {
  const result = await resolveAccount();
  if (result.kind === "ok") return result.account;
  if (result.kind === "unavailable") return null;
  const jar = await cookies();
  const hadSession = SESSION_COOKIES.some((name) => jar.has(name));
  const locale = await getLocale();
  return redirect({
    href: hadSession ? { pathname: "/sign-in", query: { reason: "session-ended" } } : "/sign-in",
    locale,
  });
}
