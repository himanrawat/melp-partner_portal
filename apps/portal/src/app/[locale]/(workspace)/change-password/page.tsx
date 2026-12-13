import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "../../../../i18n/navigation";
import { requireAccount } from "../../../../lib/account";
import { WorkspaceUnavailable } from "../../../../components/shell/workspace-unavailable";
import { Land } from "../../../../components/corbel/components/land";
import { SignOutButton } from "../../../../components/shell/sign-out-button";
import { AccessBackdrop } from "../../../../component/access/access-backdrop";
import { accessGate } from "../../../../component/access/access-gate";
import { ChangePasswordForm } from "../../../../component/access/change-password-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Access"))("changeTitle") };
}

/**
 * First sign-in with a temporary password (ADR 0010, flows 1 and 3). Outside
 * the (shell) pages, which send a person here until the password is changed.
 */
export default async function ChangePasswordPage() {
  const account = await requireAccount();
  if (!account) return <WorkspaceUnavailable />;
  if (accessGate(account.me.user) !== "change-password") return redirect({ href: "/home", locale: await getLocale() });
  const t = await getTranslations("Access");
  return (
    <div className="m relative isolate grid min-h-dvh place-items-center p-4 sm:p-6">
      <AccessBackdrop name={account.me.user.name} email={account.me.user.email} />
      <main className="grid w-full max-w-md">
        <Land
          immediate
          className="cb-pane grid w-full max-w-md gap-5 bg-(--cb-float) p-7 sm:p-8"
          aria-labelledby="change-password-title"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- brand SVG, shown as supplied */}
          <img src="/brand/melp-app-mark.svg" alt="" width={40} height={40} className="h-10 w-10" />
          <div className="grid gap-1.5">
            <h1 id="change-password-title" className="text-[28px] font-bold tracking-[-0.03em]">
              {t("changeTitle")}
            </h1>
            <p className="m-muted">{t("changeIntro")}</p>
          </div>
          <ChangePasswordForm />
          <div className="flex justify-center">
            <SignOutButton className="m-btn m-btn-quiet" />
          </div>
        </Land>
      </main>
    </div>
  );
}
