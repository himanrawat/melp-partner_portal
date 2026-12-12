import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import "./globals.css";
import { Tabs } from "./tabs";

export const metadata: Metadata = { title: "Melp admin (test)" };

/**
 * Temporary Melp staff test page (README.md): exercises the staff API end to
 * end until Melp's real admin app is connected. Never served in production.
 */
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <html lang="en">
      <body>
        <header>
          <Link href="/">Melp admin (test)</Link>
          <Tabs />
          <span>Calls the staff API with the staff token. For testing only; see docs/STAFF_API.md.</span>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
