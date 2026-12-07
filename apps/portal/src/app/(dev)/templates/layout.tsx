import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "../../globals.css";

export const metadata: Metadata = { title: "UI templates (dev)" };

/**
 * Template previews are for development only; production builds answer 404.
 * A separate root layout: the portal's root layout lives under [locale].
 */
export default function TemplatesLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
