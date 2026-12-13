import type { ReactNode } from "react";
import { AccessBackdrop } from "./access-backdrop";

/**
 * The page behind the onboarding modal: the blurred, empty workspace, a scrim
 * that dims it, and the dialog centred in front. Shared by the gate and its
 * dev preview, so both look the same.
 */
export function OnboardingStage({
  name,
  email,
  children,
}: Readonly<{ name: string; email: string; children: ReactNode }>) {
  return (
    <div className="m relative isolate grid min-h-dvh place-items-center p-4 sm:p-6">
      <AccessBackdrop name={name} email={email} />
      <div aria-hidden="true" className="fixed inset-0 -z-5 bg-(--m-scrim)" />
      <main className="grid w-full max-w-160 justify-items-center">{children}</main>
    </div>
  );
}
