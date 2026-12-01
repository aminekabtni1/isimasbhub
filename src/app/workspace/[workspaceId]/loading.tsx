export default function WorkspaceLoading() {
  return (
    <main className="workspace-surface min-h-svh bg-[#070707] px-4 py-8 text-zinc-100 sm:px-6 lg:px-8 lg:py-12" aria-busy="true" aria-label="Loading workspace">
      <div className="mx-auto max-w-[90rem] animate-pulse">
        <div className="h-40 rounded-3xl border border-white/[0.07] bg-white/[0.025]" />
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => <div key={index} className="h-44 rounded-2xl border border-white/[0.06] bg-white/[0.02]" />)}
        </div>
        <span className="sr-only">Loading workspace content…</span>
      </div>
    </main>
  );
}
