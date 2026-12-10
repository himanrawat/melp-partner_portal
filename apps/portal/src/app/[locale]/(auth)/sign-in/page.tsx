import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SignInForm } from "./_components/sign-in-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("SignIn"))("title") };
}

export default async function SignInPage({ searchParams }: Readonly<{ searchParams: Promise<{ reason?: string }> }>) {
  const { reason } = await searchParams;
  const t = await getTranslations("SignIn");
  return (
    <>
      <div className="grid gap-1.5">
        <h1 className="text-[28px] font-bold tracking-[-0.03em]">{t("title")}</h1>
        <p className="m-muted">{t("intro")}</p>
      </div>
      <SignInForm sessionEnded={reason === "session-ended"} />
    </>
  );
}
