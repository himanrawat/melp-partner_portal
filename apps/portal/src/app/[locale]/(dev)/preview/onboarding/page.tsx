import { notFound } from "next/navigation";
import { OnboardingStage } from "../../../../../component/access/onboarding-stage";

type Query = Promise<{ sample?: string }>;

/**
 * Development only: the onboarding modal over the blurred workspace, with
 * fictional data and an in-memory API. Production builds answer 404 and
 * never load the preview or its fixtures.
 */
export default async function OnboardingPreviewPage({ searchParams }: Readonly<{ searchParams: Query }>) {
  if (process.env.NODE_ENV === "production") notFound();
  const { OnboardingModalPreview } = await import("../../../../../component/access/onboarding-modal-preview");
  const { PREVIEW_SAMPLES } = await import("../../../../../component/access/onboarding-preview-samples");
  const { SAMPLE_PERSON } = await import("../../../../../component/onboarding/fixtures/onboarding");
  const { sample } = await searchParams;
  return (
    <OnboardingStage name={SAMPLE_PERSON.name} email={SAMPLE_PERSON.email}>
      <OnboardingModalPreview initial={PREVIEW_SAMPLES.find((s) => s === sample) ?? "blank"} />
    </OnboardingStage>
  );
}
