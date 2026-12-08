import { AnalyticsBento, analyticsSample } from "../../../../components/analytics-bento";

export default function AnalyticsPreview() {
  return (
    <main className="tpl-theme min-h-dvh bg-background p-6 text-foreground">
      <AnalyticsBento {...analyticsSample} />
    </main>
  );
}
