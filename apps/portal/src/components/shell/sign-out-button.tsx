"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "../../i18n/navigation";
import { PUBLIC_API_URL } from "../../lib/api/client";

/** Ends the Better Auth session, then goes to sign-in (even if the API is unreachable: the user asked to leave). */
export function useSignOut(onDone?: () => void) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const signOut = async () => {
    setBusy(true);
    try {
      await fetch(`${PUBLIC_API_URL}/api/auth/sign-out`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
    } catch {
      /* the session cookie may survive an outage; sign-in will show the right state */
    }
    onDone?.();
    router.replace("/sign-in");
    router.refresh();
  };
  return [signOut, busy] as const;
}

export function SignOutButton({ className = "m-btn", onDone }: Readonly<{ className?: string; onDone?: () => void }>) {
  const t = useTranslations("Common");
  const [signOut, busy] = useSignOut(onDone);
  return (
    <button type="button" onClick={signOut} disabled={busy} className={className} data-menu-item="">
      <LogOut size={16} strokeWidth={1.8} aria-hidden="true" />
      {t("signOut")}
    </button>
  );
}
