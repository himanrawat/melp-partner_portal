"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Requests & organizations" },
  { href: "/document", label: "Document" },
] as const;

/** The two views; organization pages belong to the first. */
export function Tabs() {
  const pathname = usePathname();
  const current = pathname.startsWith("/document") ? "/document" : "/";
  return (
    <nav aria-label="Sections" className="tabs">
      {TABS.map((tab) => (
        <Link key={tab.href} href={tab.href} aria-current={tab.href === current ? "page" : undefined}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
