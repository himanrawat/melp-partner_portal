import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SignUpForm } from "./_components/sign-up-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("SignUp"))("title") };
}

export default function SignUpPage() {
  return <SignUpForm />;
}
