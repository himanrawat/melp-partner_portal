/** The page heading row (Corbel's PageHead without the live-shoppers pill). */
export function PageTitle({ title, children }: Readonly<{ title: string; children?: React.ReactNode }>) {
  return (
    <div className="mb-5 mt-2 flex min-h-12 flex-wrap items-center gap-x-6 gap-y-3 max-md:mb-4">
      <h1 className="text-[clamp(30px,3.4vw,44px)] font-bold leading-[1.05] tracking-[-0.035em]">{title}</h1>
      {children}
    </div>
  );
}
