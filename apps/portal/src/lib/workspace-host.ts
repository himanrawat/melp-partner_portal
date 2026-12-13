/**
 * Organization subdomains (ADR 0012): with PORTAL_BASE_DOMAIN set, each
 * partner organization's workspace is served at `<slug>.<base>`
 * (abc.melppartner.com). Pure, so the server and the browser share it.
 */

/** One subdomain label; the same rule as the organization slug in the database. */
const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
/** A lower-case domain such as melppartner.com; the API validates its copy the same way. */
const DOMAIN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** Where a request is, on a portal that serves organization subdomains. */
export type WorkspaceHost = Readonly<{
  protocol: string;
  /** `:3000`, or empty for the scheme's default port. */
  port: string;
  base: string;
  /** The organization subdomain, or null on the base domain itself. */
  slug: string | null;
}>;

/** PORTAL_BASE_DOMAIN when it is a valid domain; null turns subdomains off. */
export function baseDomainOf(value: string | undefined): string | null {
  const trimmed = value?.trim().toLowerCase();
  return trimmed && DOMAIN.test(trimmed) ? trimmed : null;
}

/**
 * Reads a Host header (`abc.melppartner.com:3000`). Null when subdomains are
 * off or the host is not the base domain or one label under it (localhost, an
 * IP, a deeper subdomain): such requests keep the session's chosen account.
 */
export function readWorkspaceHost(
  options: Readonly<{ host: string | null; protocol: string; base: string | null }>,
): WorkspaceHost | null {
  const { host, protocol, base } = options;
  if (base === null || !host) return null;
  let url: URL;
  try {
    url = new URL(`${protocol}//${host}`);
  } catch {
    return null;
  }
  const port = url.port ? `:${url.port}` : "";
  const at = { protocol: url.protocol, port, base };
  if (url.hostname === base) return { ...at, slug: null };
  const suffix = `.${base}`;
  if (!url.hostname.endsWith(suffix)) return null;
  const label = url.hostname.slice(0, -suffix.length);
  return LABEL.test(label) ? { ...at, slug: label } : null;
}

/** The absolute URL of `path` (`/en/home`) in an organization's workspace, on the same scheme and port. */
export function workspaceUrl(at: WorkspaceHost, slug: string, path: string): string {
  return `${at.protocol}//${slug}.${at.base}${at.port}${path}`;
}
