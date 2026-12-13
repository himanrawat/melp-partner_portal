import type { INestApplication } from "@nestjs/common";
import { AuthAccounts } from "../platform/auth/auth-accounts.js";

export const TEST_PORTAL = "http://localhost:3000";
export const TEST_PASSWORD = "correct horse battery";

/** The cookie header a browser would send back after this response. */
export const cookieFrom = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

/**
 * A signed-in account without an organization, for tests that add
 * memberships themselves. Approved by default, as most tests need partner
 * data; the sign-up and approval flow has its own tests (access module).
 */
export async function createSignedInAccount(
  app: INestApplication,
  base: string,
  input: Readonly<{ email: string; name: string; approved?: boolean }>,
): Promise<{ id: string; cookie: string }> {
  const id = await app.get(AuthAccounts).createCredentialUser({
    name: input.name,
    email: input.email,
    password: TEST_PASSWORD,
    approvalStatus: input.approved === false ? "pending" : "approved",
    mustChangePassword: false,
  });
  const res = await fetch(`${base}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: TEST_PORTAL },
    body: JSON.stringify({ email: input.email, password: TEST_PASSWORD }),
  });
  if (res.status !== 200) throw new Error(`Test sign-in failed with ${res.status}`);
  return { id, cookie: cookieFrom(res) };
}

/** Complete partner application answers (ADR 0011) for the given person and company. */
export function applicationAnswers(input: Readonly<{ email: string; company: string }>) {
  return {
    contact: {
      firstName: "Test",
      lastName: "Partner",
      workEmail: input.email,
      phone: "+44 20 7946 0000",
      jobTitle: "Partnerships lead",
    },
    company: {
      companyName: input.company,
      companyWebsite: "https://partner.example",
      countryRegion: "united-kingdom",
      companyVertical: "it-services",
      companySize: "11-50",
    },
    partnership: {
      track: "referral",
      audienceType: null,
      promotionChannels: null,
      goals: "Refer customers who need Melp.",
    },
  } as const;
}

/** An acceptance of the partner agreement at the default configured version. */
export function agreementAcceptance(input: Readonly<{ legalName: string; version?: string }>) {
  return {
    version: input.version ?? "1",
    legalName: input.legalName,
    address: "1 Test Street",
    city: "London",
    postalCode: "N1 1AA",
    signerName: "Test Partner",
    signerTitle: "Partnerships lead",
    accepted: true,
  } as const;
}

/**
 * The approved admin's last onboarding steps: accepts the agreement and
 * puts payout details off ("Add later"), which opens the workspace.
 */
export async function finishPartnerSetup(
  base: string,
  input: Readonly<{ cookie: string; legalName: string }>,
): Promise<void> {
  const headers = { origin: TEST_PORTAL, cookie: input.cookie, "content-type": "application/json" };
  const agreement = await fetch(`${base}/onboarding/agreement`, {
    method: "POST",
    headers,
    body: JSON.stringify(agreementAcceptance(input)),
  });
  if (agreement.status !== 200) throw new Error(`Test agreement failed with ${agreement.status}`);
  const later = await fetch(`${base}/onboarding/payout/later`, {
    method: "POST",
    headers: { origin: TEST_PORTAL, cookie: input.cookie },
  });
  if (later.status !== 200) throw new Error(`Test payout deferral failed with ${later.status}`);
}
