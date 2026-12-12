import { getLocale } from "next-intl/server";
import { redirect } from "../../i18n/navigation";
import { WorkspaceUnavailable } from "../../components/shell/workspace-unavailable";
import { loadOnboarding } from "../onboarding/onboarding-source";
import type { AccessGate } from "./access-gate";
import { AccessScreen } from "./access-screen";
import { OnboardingModal } from "./onboarding-modal";
import { OnboardingStage } from "./onboarding-stage";

type Person = Readonly<{ name: string; email: string }>;

type Props = Readonly<{
  gate: Exclude<AccessGate, "ready">;
  person: Person;
  /** The organization a same-domain sign-up waits to join (MeResponse.joinRequest), if any. */
  joinOrganization?: string | null;
}>;

/**
 * What a person sees instead of a workspace page until their gate is
 * "ready" (ADR 0010, ADR 0011): the change-password page, the partner
 * application, or the waiting or closed screen. The page's own data is
 * never loaded or rendered.
 */
export async function GateScreen({ gate, person, joinOrganization = null }: Props) {
  switch (gate) {
    case "change-password":
      return redirect({ href: "/change-password", locale: await getLocale() });
    case "onboarding":
      return <OnboardingScreen person={person} />;
    case "waiting":
    case "closed":
      return <AccessScreen gate={gate} name={person.name} email={person.email} joinOrganization={joinOrganization} />;
  }
}

async function OnboardingScreen({ person }: Readonly<{ person: Person }>) {
  const state = await loadOnboarding();
  // Without the record the answers saved so far cannot be shown: an outage, never an empty form.
  if (state.status !== "ready" || state.data === null) return <WorkspaceUnavailable />;
  return (
    <OnboardingStage name={person.name} email={person.email}>
      <OnboardingModal name={person.name} email={person.email} onboarding={state.data} />
    </OnboardingStage>
  );
}
