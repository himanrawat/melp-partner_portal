"use client";

import { useState, useTransition } from "react";
import { ArrowRight, CircleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { MemberOrganization } from "@melp/contracts";
import { useRouter } from "../../../../../i18n/navigation";
import { switchAccount } from "../../../../../lib/switch-account";
import { workspaceUrl, type WorkspaceHost } from "../../../../../lib/workspace-host";
import { Land } from "../../../../../components/corbel/components/land";

/**
 * One button per membership; choosing one makes it the session's account and
 * opens Home, on that organization's subdomain when the portal serves them.
 */
export function AccountList({
  organizations,
  activeId,
  workspace,
}: Readonly<{
  organizations: readonly Readonly<MemberOrganization>[];
  activeId: string | null;
  workspace: WorkspaceHost | null;
}>) {
  const t = useTranslations("SelectAccount");
  const tRoles = useTranslations("Roles");
  const router = useRouter();
  const locale = useLocale();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [choosing, setChoosing] = useState<string | null>(null);

  const choose = (org: MemberOrganization) => {
    setMessage(null);
    setChoosing(org.id);
    startTransition(async () => {
      const outcome = await switchAccount(org.id);
      if (outcome.kind === "switched" && workspace) {
        globalThis.location.assign(workspaceUrl(workspace, outcome.organization.slug, `/${locale}/home`));
        return;
      }
      if (outcome.kind === "switched") {
        router.replace("/home");
        return;
      }
      setChoosing(null);
      if (outcome.kind === "session-ended") {
        router.replace({ pathname: "/sign-in", query: { reason: "session-ended" } });
      } else if (outcome.kind === "no-longer-member") {
        setMessage(t("noLongerAccess", { name: org.name }));
        router.refresh();
      } else {
        setMessage(t("failed"));
      }
    });
  };

  return (
    <div className="grid gap-3">
      {message && (
        <p role="alert" className="m-alert" data-tone="error">
          <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" className="mt-px flex-none text-(--m-red-700)" />
          {message}
        </p>
      )}
      <ul className="grid gap-2">
        {organizations.map((org) => (
          <li key={org.id}>
            <Land
              as="div"
              immediate
              className="cb-pane transition-shadow hover:shadow-[inset_0_0_0_1.5px_var(--cb-text)]"
            >
              <button
                type="button"
                onClick={() => choose(org)}
                disabled={pending}
                aria-busy={choosing === org.id}
                aria-current={org.id === activeId ? "true" : undefined}
                className="flex w-full items-center gap-3 rounded-[22px] px-4 py-3.5 text-start disabled:cursor-wait"
              >
                <span className="grid min-w-0 flex-1 leading-[1.3]">
                  <b className="truncate text-[15px]">{org.name}</b>
                  <small className="m-muted text-[13px] font-medium">{tRoles(org.role)}</small>
                </span>
                <ArrowRight size={18} strokeWidth={1.8} aria-hidden="true" className="flex-none rtl:-scale-x-100" />
              </button>
            </Land>
          </li>
        ))}
      </ul>
    </div>
  );
}
