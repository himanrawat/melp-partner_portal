/**
 * Free and consumer email providers. People on these domains are never
 * grouped into one organization (docs/PARTNER_ACCESS_PLAN.md): each such
 * person is their own organization. Not exhaustive; Melp staff can still
 * separate or merge organizations by hand.
 */
export const PUBLIC_EMAIL_DOMAINS: ReadonlySet<string> = new Set([
  "aol.com",
  "gmail.com",
  "googlemail.com",
  "gmx.com",
  "gmx.net",
  "hey.com",
  "hotmail.com",
  "icloud.com",
  "live.com",
  "mac.com",
  "mail.com",
  "me.com",
  "msn.com",
  "outlook.com",
  "pm.me",
  "proton.me",
  "protonmail.com",
  "rediffmail.com",
  "yahoo.com",
  "yandex.com",
  "zoho.com",
  "zohomail.com",
]);

/** The domain after the last "@", lower case; null when there is none. */
export function emailDomainOf(email: string): string | null {
  const at = email.lastIndexOf("@");
  if (at < 1 || at === email.length - 1) return null;
  return email
    .slice(at + 1)
    .trim()
    .toLowerCase();
}

/** The domain an organization owns for this email: null for public providers. */
export function companyDomainOf(email: string): string | null {
  const domain = emailDomainOf(email);
  if (domain === null || PUBLIC_EMAIL_DOMAINS.has(domain)) return null;
  return domain;
}
