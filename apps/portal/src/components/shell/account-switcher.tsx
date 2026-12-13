"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import type { MemberOrganization } from "@melp/contracts";
import { useRouter } from "../../i18n/navigation";
import { switchAccount } from "../../lib/switch-account";
import { workspaceUrl, type WorkspaceHost } from "../../lib/workspace-host";
import { CALM } from "../corbel/lib/motion";
import { useToast } from "./toasts";
import { useDismiss } from "./use-dismiss";

/** The partner account in the top bar; opens a menu to switch to another membership. */
export function AccountSwitcher({
  active,
  organizations,
  workspace,
}: Readonly<{
  active: MemberOrganization;
  organizations: readonly MemberOrganization[];
  workspace: WorkspaceHost | null;
}>) {
  const t = useTranslations("Switcher");
  const tSelect = useTranslations("SelectAccount");
  const tRoles = useTranslations("Roles");
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const boxRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, boxRef, triggerRef);
  const multiple = organizations.length > 1;

  const choose = (org: MemberOrganization) => {
    setOpen(false);
    triggerRef.current?.focus();
    if (org.id === active.id) return;
    startTransition(async () => {
      const outcome = await switchAccount(org.id);
      if (outcome.kind === "switched" && workspace) {
        // Each organization has its own subdomain: the API reads the account from the host (ADR 0012).
        globalThis.location.assign(workspaceUrl(workspace, outcome.organization.slug, globalThis.location.pathname));
      } else if (outcome.kind === "switched") {
        toast(t("switched", { name: outcome.organization.name }));
        router.refresh();
      } else if (outcome.kind === "no-longer-member") {
        toast(tSelect("noLongerAccess", { name: org.name }), "error");
        router.refresh();
      } else if (outcome.kind === "session-ended") {
        router.replace({ pathname: "/sign-in", query: { reason: "session-ended" } });
      } else {
        toast(tSelect("failed"), "error");
      }
    });
  };

  const face = (
    <span className="grid min-w-0 text-start leading-[1.2]">
      <b className="truncate text-[17px] font-bold tracking-[-0.02em] max-md:text-[15px]">{active.name}</b>
      <small className="m-muted truncate text-xs">{tRoles(active.role)}</small>
    </span>
  );

  if (!multiple) return <div className="inline-flex min-w-0 items-center gap-2.5">{face}</div>;

  return (
    <div ref={boxRef} className="relative min-w-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={open ? "m-account-menu" : undefined}
        aria-busy={pending}
        className="inline-flex min-w-0 items-center gap-2 rounded-[14px] py-1 pe-2 transition-colors hover:bg-(--m-well)"
      >
        {face}
        <span className="sr-only">{t("label")}</span>
        <ChevronDown
          size={16}
          strokeWidth={2}
          aria-hidden="true"
          className={`flex-none transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            id="m-account-menu"
            role="group"
            aria-label={t("heading")}
            className="m-menu m-float inset-s-0"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.14 } }}
            transition={{ duration: 0.3, ease: CALM }}
          >
            <p className="m-faint px-3 pt-1.5 pb-1 text-[12.5px] font-semibold">{t("heading")}</p>
            {organizations.map((org) => {
              const on = org.id === active.id;
              return (
                <button
                  key={org.id}
                  type="button"
                  data-menu-item=""
                  aria-current={on ? "true" : undefined}
                  onClick={() => choose(org)}
                  className="m-menu-item"
                >
                  <span className="grid min-w-0 flex-1 leading-tight">
                    <span className="truncate">{org.name}</span>
                    <small className="m-muted text-xs font-medium">{tRoles(org.role)}</small>
                  </span>
                  {on && (
                    <>
                      <Check size={16} strokeWidth={2.2} aria-hidden="true" />
                      <span className="sr-only">{t("current")}</span>
                    </>
                  )}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
