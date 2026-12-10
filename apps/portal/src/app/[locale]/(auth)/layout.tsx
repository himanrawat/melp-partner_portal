import { Land } from "../../../components/corbel/components/land";

/** Sign-in and sign-up: one centred card on the Melp background. */
export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <main className="m grid min-h-dvh place-items-center p-4 sm:p-6">
      <Land immediate className="cb-pane grid w-full max-w-md gap-5 p-7 sm:p-8">
        {/* eslint-disable-next-line @next/next/no-img-element -- brand SVG, shown as supplied */}
        <img src="/brand/melp-app-mark.svg" alt="" width={40} height={40} className="h-10 w-10" />
        {children}
      </Land>
    </main>
  );
}
