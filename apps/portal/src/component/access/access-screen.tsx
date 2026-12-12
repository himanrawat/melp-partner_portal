import { useTranslations } from "next-intl";
import { Land } from "../../components/corbel/components/land";
import { SignOutButton } from "../../components/shell/sign-out-button";
import { StatePanel } from "../state/state-panel";
import type { StateKind } from "../state/state-kind";
import type { AccessGate } from "./access-gate";
import { AccessBackdrop } from "./access-backdrop";

type ScreenGate = Extract<AccessGate, "waiting" | "closed">;

const SCREEN = {
  waiting: { kind: "pending", title: "waitingTitle", body: "waitingBody" },
  closed: { kind: "noAccess", title: "closedTitle", body: "closedBody" },
} as const satisfies Record<ScreenGate, { kind: StateKind; title: string; body: string }>;

type Props = Readonly<{
  gate: ScreenGate;
  name: string;
  email: string;
  /** The organization a same-domain sign-up asked to join (ADR 0012); null for a new partner's request. */
  joinOrganization: string | null;
}>;

/**
 * Shown in place of every workspace page while the request is with Melp, or
 * with the company's admin for someone asking to join, or after it was
 * declined. The page's data is never rendered.
 */
export function AccessScreen({ gate, name, email, joinOrganization }: Props) {
  const t = useTranslations("Access");
  const screen = SCREEN[gate];
  const joining = gate === "waiting" && joinOrganization !== null;
  return (
    <div className="m relative isolate grid min-h-dvh place-items-center p-4 sm:p-6">
      <AccessBackdrop name={name} email={email} />
      <main className="grid w-full max-w-md">
        <Land immediate className="cb-pane w-full max-w-md bg-(--cb-float) p-8 max-sm:p-6">
          <StatePanel
            kind={screen.kind}
            headingLevel={1}
            title={joining ? t("joinWaitingTitle", { org: joinOrganization }) : t(screen.title)}
            description={joining ? t("joinWaitingBody", { org: joinOrganization }) : t(screen.body)}
            actions={<SignOutButton />}
            detail={t("signedInAs", { email })}
          />
        </Land>
      </main>
    </div>
  );
}
