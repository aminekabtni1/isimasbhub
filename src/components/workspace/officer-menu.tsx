import { LogOut, UserRound } from "lucide-react";

import type { AuthorizedOfficer } from "@/lib/auth/authorization";

export function OfficerMenu({ officer }: { officer: AuthorizedOfficer }) {
  return (
    <details className="group relative">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2 text-left transition hover:border-white/15 hover:bg-white/[0.045] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/15 [&::-webkit-details-marker]:hidden">
        <span className="flex size-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.05]">
          <UserRound className="size-4 text-zinc-300" aria-hidden="true" />
        </span>
        <span className="hidden min-w-0 sm:block">
          <span className="block truncate text-sm font-medium text-zinc-200">{officer.label}</span>
          <span className="block text-xs text-zinc-500">{officer.unitCode} · {officer.role}</span>
        </span>
      </summary>
      <div className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-white/10 bg-[#111]/95 p-2 shadow-2xl shadow-black/60 backdrop-blur-xl">
        <div className="border-b border-white/[0.07] px-3 py-3">
          <p className="text-sm font-medium text-zinc-200">{officer.label}</p>
          <p className="mt-1 text-xs text-zinc-500">@{officer.username}</p>
        </div>
        <form action="/auth/signout" method="post" className="pt-2">
          <button
            type="submit"
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-zinc-400 transition hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/15"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Sign out
          </button>
        </form>
      </div>
    </details>
  );
}
