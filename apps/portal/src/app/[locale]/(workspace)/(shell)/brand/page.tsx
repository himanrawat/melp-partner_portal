import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PlannedPage } from "../../../../../components/shell/planned-page";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Nav"))("brand") };
}

export default function Page() {
  return <PlannedPage id="brand" />;
}
