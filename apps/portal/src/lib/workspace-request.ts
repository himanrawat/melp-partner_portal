import "server-only";
import { headers } from "next/headers";
import { baseDomainOf, readWorkspaceHost, type WorkspaceHost } from "./workspace-host";

/** Sent on the server's API calls for a page on an organization subdomain; the API reads it (ADR 0012). */
export const WORKSPACE_HEADER = "x-melp-workspace";

/** PORTAL_BASE_DOMAIN, or null when organization subdomains are off (local development). */
export function portalBaseDomain(): string | null {
  return baseDomainOf(process.env.PORTAL_BASE_DOMAIN);
}

/**
 * The organization subdomain this request is on, read from the Host (or the
 * proxy's X-Forwarded-Host). A forged value cannot reach another company: the
 * API only chooses among the signed-in person's own memberships.
 */
export async function requestWorkspace(): Promise<WorkspaceHost | null> {
  const base = portalBaseDomain();
  if (base === null) return null;
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = proto ? `${proto}:` : "http:";
  return readWorkspaceHost({ host: h.get("x-forwarded-host") ?? h.get("host"), protocol, base });
}
