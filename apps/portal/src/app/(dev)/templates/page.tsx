import Link from "next/link";

const TEMPLATES = [
  {
    href: "/templates/states",
    name: "StatePanel states",
    note: "Empty, error, gated, pending and success states in every palette",
  },
  {
    href: "/templates/partner-home",
    name: "Partner Home UI plan",
    note: "Corbel pieces, sample data: with data and new-partner states",
  },
  { href: "/templates/corbel", name: "Corbel sales dashboard", note: "Full app shell: dock, tabs, orders, settings" },
  { href: "/templates/analytics", name: "Analytics bento", note: "Revenue, sessions, treemap, radar" },
  { href: "/templates/finance", name: "Finance bento", note: "Net worth, allocation, cash flow, holdings" },
  { href: "/templates/web3", name: "Web3 bento", note: "Dark portfolio tiles" },
];

export default function TemplatesIndex() {
  return (
    <main className="mx-auto grid max-w-2xl gap-4 p-8">
      <h1 className="text-2xl font-semibold">UI templates</h1>
      <p className="text-sm opacity-70">
        Reference material from 21st.dev. Sample data only. See src/components/TEMPLATES.md.
      </p>
      <ul className="grid gap-2">
        {TEMPLATES.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className="block rounded-xl border p-4 hover:bg-black/5">
              <b className="block">{t.name}</b>
              <span className="text-sm opacity-70">{t.note}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
