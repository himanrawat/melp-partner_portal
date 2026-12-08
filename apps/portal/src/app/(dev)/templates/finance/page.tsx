import { FinanceBento, financeSample } from "../../../../components/finance-bento";

export default function FinancePreview() {
  return (
    <main className="tpl-theme min-h-dvh bg-background p-6 text-foreground">
      <FinanceBento data={financeSample} />
    </main>
  );
}
