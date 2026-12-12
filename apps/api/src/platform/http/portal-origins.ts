/** One subdomain label: what an organization's slug can be (ADR 0012). */
const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

export type PortalOrigins = Readonly<{ portalOrigin: string; portalBaseDomain: string | null }>;

/**
 * Whether a browser origin is the portal: its configured origin, or, when a
 * base domain is set for UAT and staging, one organization subdomain of it
 * (`https://abc.melppartner.com`) on the portal's own scheme and port.
 */
export function isPortalOrigin(origin: string, config: PortalOrigins): boolean {
  return origin === config.portalOrigin || workspaceOfOrigin(origin, config) !== null;
}

/** The organization subdomain label of a portal origin (`abc` for https://abc.melppartner.com); null for any other origin. */
export function workspaceOfOrigin(origin: string, config: PortalOrigins): string | null {
  if (config.portalBaseDomain === null) return null;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return null;
  }
  const portal = new URL(config.portalOrigin);
  if (url.protocol !== portal.protocol || url.port !== portal.port || url.origin !== origin) return null;
  const suffix = `.${config.portalBaseDomain}`;
  if (!url.hostname.endsWith(suffix)) return null;
  const label = url.hostname.slice(0, -suffix.length);
  return LABEL.test(label) ? label : null;
}

/** A subdomain label sent by the portal's server in WORKSPACE_HEADER, when it is one. */
export function workspaceLabel(value: string | undefined): string | null {
  return value !== undefined && LABEL.test(value) ? value : null;
}

/**
 * Sent by the portal's server on API calls it makes for a page served on an
 * organization subdomain (browser calls carry the subdomain in Origin).
 */
export const WORKSPACE_HEADER = "x-melp-workspace";
