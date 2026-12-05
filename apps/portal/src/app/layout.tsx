import type { Metadata } from "next";
import "@melp/ui/styles.css";

export const metadata: Metadata = {
  title: "Melp App Partner Portal",
  description: "Partner portal workspace scaffold",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
